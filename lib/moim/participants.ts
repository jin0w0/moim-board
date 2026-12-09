import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { participants } from "@/lib/db/schema";
import type { Deps } from "./context";
import { hashPin, readSessionToken, signSessionToken, verifyPin } from "./credentials";
import { roomExists } from "./rooms";
import { validateEntry, type EntryField, type FieldErrors } from "./validation";

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A Participant as every response shows it. Never carries the PIN hash. */
export type Participant = { id: string; nickname: string };

/**
 * Outcome of an entry attempt. Ticket 04 extends this union (remaining
 * attempts on `wrong_pin`, plus `locked` and `room_full`).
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
  | { ok: false; status: "wrong_pin" };

type ParticipantRow = typeof participants.$inferSelect;

function toParticipant(row: Pick<ParticipantRow, "id" | "nickname">): Participant {
  return { id: row.id, nickname: row.nickname };
}

function entered(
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
 * one enters as that Participant only when the PIN matches.
 */
export async function enter(
  deps: Deps,
  roomId: string,
  input: unknown,
): Promise<EntryResult> {
  const validated = validateEntry(input);
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };
  const { nickname, pin } = validated.value;
  if (!(await roomExists(deps, roomId))) return { ok: false, status: "room_not_found" };

  const [existing] = await deps.db
    .select()
    .from(participants)
    .where(and(eq(participants.roomId, roomId), eq(participants.nickname, nickname)));

  if (existing) {
    if (!(await verifyPin(pin, existing.pinHash))) return { ok: false, status: "wrong_pin" };
    return entered(deps, "entered", existing);
  }

  const [created] = await deps.db
    .insert(participants)
    .values({
      id: randomUUID(),
      roomId,
      nickname,
      pinHash: await hashPin(pin),
      createdAt: deps.clock(),
    })
    .returning();
  return entered(deps, "created", created);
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
  if (!participantId || !UUID_PATTERN.test(participantId)) return null;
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
