import { randomUUID } from "node:crypto";
import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { availabilities, participants, rooms, tasks } from "@/lib/db/schema";
import type { Deps } from "./context";
import { hashPin, readSessionToken, signSessionToken, verifyPin } from "./credentials";
import { LOCK_MINUTES, MAX_FAILED_ATTEMPTS, MAX_PARTICIPANTS } from "./entry-policy";
import { isUuid } from "./ids";
import { findRoom } from "./rooms";
import { validateEntry, type EntryField, type FieldErrors } from "./validation";

/** A Participant as every response shows it. Never carries the PIN hash. */
export type Participant = { id: string; nickname: string };

/**
 * Outcome of an entry attempt. `wrong_pin` tells how many attempts remain
 * before the lock; `locked` refuses any PIN until `lockedUntil`, which is
 * `retryAfterSeconds` (at least 1, per the injected clock) away; `room_full`
 * refuses a new nickname (existing Participants can still enter).
 */
export type EntryResult =
  | {
      ok: true;
      status: "created" | "entered";
      participant: Participant;
      sessionToken: string;
    }
  | { ok: false; status: "invalid"; errors: FieldErrors<EntryField> }
  | { ok: false; status: "room_not_found" }
  | { ok: false; status: "wrong_pin"; remainingAttempts: number }
  | { ok: false; status: "locked"; lockedUntil: Date; retryAfterSeconds: number }
  | { ok: false; status: "room_full" };

const LOCK_MS = LOCK_MINUTES * 60 * 1000;

type ParticipantRow = typeof participants.$inferSelect;

function toParticipant(row: Pick<ParticipantRow, "id" | "nickname">): Participant {
  return { id: row.id, nickname: row.nickname };
}

function entrySuccess(
  deps: Deps,
  status: "created" | "entered",
  row: ParticipantRow,
): EntryResult {
  return {
    ok: true,
    status,
    participant: toParticipant(row),
    sessionToken: signSessionToken(row.id, deps.sessionSecret),
  };
}

/**
 * Entry: an unused nickname creates a new Participant with that PIN; a used
 * one enters as that Participant only when the PIN matches. Protected per
 * ADR 0001: 5 consecutive wrong PINs lock the Participant for 5 minutes, and
 * a Room of 30 refuses new nicknames. When two people enter with the same
 * new nickname at once, one creates it and the other is judged by PIN.
 */
export async function enter(
  deps: Deps,
  roomId: string,
  input: unknown,
): Promise<EntryResult> {
  const validated = validateEntry(input);
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };
  const { nickname, pin } = validated.value;
  if (!(await findRoom(deps, roomId))) return { ok: false, status: "room_not_found" };

  const byNickname = and(eq(participants.roomId, roomId), eq(participants.nickname, nickname));
  const [existing] = await deps.db.select().from(participants).where(byNickname);
  if (existing) return enterExisting(deps, existing, pin);

  const pinHash = await hashPin(pin);
  const outcome = await deps.db.transaction(async (tx) => {
    // Lock the room row so concurrent new nicknames are counted one at a time.
    await tx.select({ id: rooms.id }).from(rooms).where(eq(rooms.id, roomId)).for("update");
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(participants)
      .where(eq(participants.roomId, roomId));
    if (count >= MAX_PARTICIPANTS) {
      // A concurrent entry may have just taken this nickname: judge by PIN then.
      const [taken] = await tx.select().from(participants).where(byNickname);
      return taken ? { kind: "existing" as const, row: taken } : { kind: "room_full" as const };
    }
    const [created] = await tx
      .insert(participants)
      .values({ id: randomUUID(), roomId, nickname, pinHash, createdAt: deps.clock() })
      .onConflictDoNothing()
      .returning();
    if (created) return { kind: "created" as const, row: created };
    const [taken] = await tx.select().from(participants).where(byNickname);
    return { kind: "existing" as const, row: taken };
  });

  switch (outcome.kind) {
    case "room_full":
      return { ok: false, status: "room_full" };
    case "created":
      return entrySuccess(deps, "created", outcome.row);
    case "existing":
      return enterExisting(deps, outcome.row, pin);
  }
}

/**
 * PIN check for an existing Participant. A lock refuses even the right PIN;
 * the lock is re-checked by the conditional UPDATEs, so a lock set by a
 * concurrent request after `row` was read still wins.
 */
async function enterExisting(
  deps: Deps,
  row: ParticipantRow,
  pin: string,
): Promise<EntryResult> {
  const now = deps.clock();
  if (row.lockedUntil && row.lockedUntil > now) return locked(row.lockedUntil, now);
  if (!(await verifyPin(pin, row.pinHash))) return recordFailure(deps, row.id, now);

  const [reset] = await deps.db
    .update(participants)
    .set({ failedAttempts: 0, lockedUntil: null })
    .where(and(eq(participants.id, row.id), notLocked(now)))
    .returning();
  if (!reset) return currentLock(deps, row.id);
  return entrySuccess(deps, "entered", reset);
}

function locked(lockedUntil: Date, now: Date): EntryResult {
  const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000));
  return { ok: false, status: "locked", lockedUntil, retryAfterSeconds };
}

/** No lock, or one that has passed at `now`. */
function notLocked(now: Date) {
  return or(isNull(participants.lockedUntil), lte(participants.lockedUntil, now));
}

/**
 * Counts one failed attempt in a single UPDATE, so concurrent wrong PINs
 * each see their own count. The attempt that reaches the limit sets the lock
 * and starts the count afresh for after it; attempts against a live lock
 * change nothing and report the lock.
 */
async function recordFailure(deps: Deps, participantId: string, now: Date): Promise<EntryResult> {
  const until = new Date(now.getTime() + LOCK_MS).toISOString();
  const reachesLimit = sql`${participants.failedAttempts} + 1 >= ${MAX_FAILED_ATTEMPTS}`;
  const [row] = await deps.db
    .update(participants)
    .set({
      failedAttempts: sql`case when ${reachesLimit} then 0 else ${participants.failedAttempts} + 1 end`,
      lockedUntil: sql`case when ${reachesLimit} then ${until}::timestamptz else null end`,
    })
    .where(and(eq(participants.id, participantId), notLocked(now)))
    .returning({
      failedAttempts: participants.failedAttempts,
      lockedUntil: participants.lockedUntil,
    });
  if (!row) return currentLock(deps, participantId);
  if (row.lockedUntil) return locked(row.lockedUntil, now);
  return {
    ok: false,
    status: "wrong_pin",
    remainingAttempts: MAX_FAILED_ATTEMPTS - row.failedAttempts,
  };
}

/** Re-reads the lock a concurrent request set. */
async function currentLock(deps: Deps, participantId: string): Promise<EntryResult> {
  const [row] = await deps.db
    .select({ lockedUntil: participants.lockedUntil })
    .from(participants)
    .where(eq(participants.id, participantId));
  const now = deps.clock();
  return locked(row.lockedUntil ?? now, now);
}

/**
 * Session check: the Participant a session token belongs to in this room, or
 * `null` for a Viewer (no token, bad signature, unknown participant, or a
 * participant of another room).
 */
export async function checkSession(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
): Promise<Participant | null> {
  if (!sessionToken) return null;
  const participantId = readSessionToken(sessionToken, deps.sessionSecret);
  if (!participantId || !isUuid(participantId)) return null;
  const [row] = await deps.db
    .select({ id: participants.id, nickname: participants.nickname })
    .from(participants)
    .where(and(eq(participants.id, participantId), eq(participants.roomId, roomId)));
  return row ? toParticipant(row) : null;
}

/** All Participants of a room, in entry order. */
export async function listParticipants(deps: Deps, roomId: string): Promise<Participant[]> {
  return deps.db
    .select({ id: participants.id, nickname: participants.nickname })
    .from(participants)
    .where(eq(participants.roomId, roomId))
    .orderBy(asc(participants.createdAt), asc(participants.id));
}

export type RemoveParticipantResult =
  /** `removedSelf`: the caller removed themself and is now a Viewer. */
  | { ok: true; removedSelf: boolean }
  /** The target is not a Participant of this room (e.g. already removed). */
  | { ok: false; status: "participant_not_found" }
  /** The target is still the Assignee of `taskCount` Tasks; nothing changed. */
  | { ok: false; status: "has_tasks"; taskCount: number }
  | { ok: false; status: "room_not_found" | "viewer" };

/**
 * Participant Removal (ADR 0002): any Participant removes any Participant of
 * the room, themself included, as if they had never entered. Their
 * Availability goes with them and their nickname becomes free again. Refused
 * while they are the Assignee of any Task: the check and the deletes share a
 * transaction, and a Task assigned in between trips the tasks → participants
 * foreign key, which is reported as `has_tasks` too.
 */
export async function removeParticipant(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  participantId: string,
): Promise<RemoveParticipantResult> {
  if (!(await findRoom(deps, roomId))) return { ok: false, status: "room_not_found" };
  const me = await checkSession(deps, roomId, sessionToken);
  if (!me) return { ok: false, status: "viewer" };
  if (!isUuid(participantId)) return { ok: false, status: "participant_not_found" };

  try {
    return await deps.db.transaction(async (tx): Promise<RemoveParticipantResult> => {
      const [target] = await tx
        .select({ id: participants.id })
        .from(participants)
        .where(and(eq(participants.id, participantId), eq(participants.roomId, roomId)))
        .for("update");
      if (!target) return { ok: false, status: "participant_not_found" };
      const taskCount = await countAssignedTasks(tx, participantId);
      if (taskCount > 0) return { ok: false, status: "has_tasks", taskCount };

      await tx.delete(availabilities).where(eq(availabilities.participantId, participantId));
      await tx.delete(participants).where(eq(participants.id, participantId));
      return { ok: true, removedSelf: participantId === me.id };
    });
  } catch (err) {
    if (!isForeignKeyViolation(err)) throw err;
    const taskCount = await countAssignedTasks(deps.db, participantId);
    return { ok: false, status: "has_tasks", taskCount };
  }
}

async function countAssignedTasks(db: Pick<Deps["db"], "select">, participantId: string) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tasks)
    .where(eq(tasks.assigneeId, participantId));
  return count;
}

/** Postgres foreign_key_violation; Drizzle puts the driver error on `cause`. */
function isForeignKeyViolation(err: unknown): boolean {
  const field = (e: unknown, name: "code" | "cause") =>
    typeof e === "object" && e !== null ? (e as Record<string, unknown>)[name] : undefined;
  return field(err, "code") === "23503" || field(field(err, "cause"), "code") === "23503";
}
