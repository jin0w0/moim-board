import { eq } from "drizzle-orm";
import { customAlphabet } from "nanoid";
import { rooms } from "@/lib/db/schema";
import {
  deleteRoomAvailabilityOnDate,
  listAvailability,
  listRoomAvailability,
} from "./availability";
import { bestWindows, type BestWindow } from "./best-windows";
import type { Deps, Tx } from "./context";
import { checkSession, listParticipants, type Participant } from "./participants";
import { aggregateSlotAvailability, type SlotAvailability } from "./slot-availability";
import type { Slot } from "./slots";
import { listTasks, type Task } from "./tasks";
import {
  CANDIDATE_DATES_MAX,
  validateCandidateDate,
  validateCandidateDateToRemove,
  validateCreateRoom,
  validateTitle,
  type CreateRoomField,
  type FieldErrors,
} from "./validation";
import { kstToday } from "./time";

const ROOM_ID_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
const ROOM_ID_LENGTH = 10;
const newRoomId = customAlphabet(ROOM_ID_ALPHABET, ROOM_ID_LENGTH);
const ROOM_ID_PATTERN = /^[0-9A-Za-z_-]{10}$/;

export type Room = {
  id: string;
  title: string;
  candidateDates: string[];
  startMinute: number;
  endMinute: number;
};

export type CreateRoomResult =
  | { ok: true; roomId: string }
  | { ok: false; status: "invalid"; errors: FieldErrors<CreateRoomField> };

export type RoomView = {
  room: Room;
  /** Every Participant of the room, in entry order. */
  participants: Participant[];
  /** The Participant this session belongs to, or `null` for a Viewer. */
  me: Participant | null;
  /** My saved Slots (date, then start minute); empty for a Viewer. */
  myAvailability: Slot[];
  /** Every Task of the room, oldest first, with overdue flags. */
  tasks: Task[];
  /**
   * Every Slot of the room (dates, then start minute) with the IDs of the
   * Participants available then, in entry order. Same for Viewers.
   */
  slotAvailability: SlotAvailability[];
  /**
   * Top 3 Best Windows across all Participants (empty when nobody has saved
   * any Slot). The total for "N/전체 명" is `participants.length`.
   */
  bestWindows: BestWindow[];
};

export async function createRoom(
  deps: Deps,
  input: unknown,
): Promise<CreateRoomResult> {
  const now = deps.clock();
  const validated = validateCreateRoom(input, kstToday(now));
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };

  const id = newRoomId();
  await deps.db.insert(rooms).values({ id, ...validated.value, createdAt: now });
  return { ok: true, roomId: id };
}

/** The room with this ID (candidate dates ascending), or `null`. */
export async function findRoom(deps: Deps, roomId: string): Promise<Room | null> {
  if (!ROOM_ID_PATTERN.test(roomId)) return null;
  const [row] = await deps.db
    .select({
      id: rooms.id,
      title: rooms.title,
      candidateDates: rooms.candidateDates,
      startMinute: rooms.startMinute,
      endMinute: rooms.endMinute,
    })
    .from(rooms)
    .where(eq(rooms.id, roomId));
  if (!row) return null;
  return { ...row, candidateDates: [...row.candidateDates].sort() };
}

export type RenameRoomResult =
  | { ok: true; room: Room }
  | { ok: false; status: "room_not_found" }
  /** The caller is a Viewer: only Participants can edit the room. */
  | { ok: false; status: "viewer" }
  | { ok: false; status: "invalid"; errors: FieldErrors<"title"> };

/**
 * Change the room's title as the session's Participant (any Participant may,
 * ADR 0002). Same title rule as creating a room; concurrent renames end with
 * the last one written. Checks run room → session → input.
 */
export async function renameRoom(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  title: unknown,
): Promise<RenameRoomResult> {
  if (!(await findRoom(deps, roomId))) return { ok: false, status: "room_not_found" };
  if (!(await checkSession(deps, roomId, sessionToken))) return { ok: false, status: "viewer" };
  const validated = validateTitle(title);
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };

  await deps.db.update(rooms).set({ title: validated.value }).where(eq(rooms.id, roomId));
  const room = await findRoom(deps, roomId);
  if (!room) return { ok: false, status: "room_not_found" };
  return { ok: true, room };
}

/**
 * Runs `fn` in a transaction holding the room row lock (SELECT … FOR UPDATE,
 * as entry does for the participant cap), passing the room's current
 * candidate dates (ascending). Concurrent candidate-date edits of one room
 * run one at a time, so a check-then-update inside `fn` is atomic. Returns
 * `null` without calling `fn` if the room does not exist.
 */
export async function withLockedRoom<T>(
  deps: Deps,
  roomId: string,
  fn: (tx: Tx, candidateDates: string[]) => Promise<T>,
): Promise<T | null> {
  return deps.db.transaction(async (tx) => {
    const [row] = await tx
      .select({ candidateDates: rooms.candidateDates })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .for("update");
    if (!row) return null;
    return fn(tx, [...row.candidateDates].sort());
  });
}

/** Writes a room's candidate dates (sorted) inside `withLockedRoom`; returns them. */
export async function setCandidateDates(
  tx: Tx,
  roomId: string,
  candidateDates: string[],
): Promise<string[]> {
  const sorted = [...candidateDates].sort();
  await tx.update(rooms).set({ candidateDates: sorted }).where(eq(rooms.id, roomId));
  return sorted;
}

export type AddCandidateDateResult =
  | { ok: true; candidateDates: string[] }
  | { ok: false; status: "room_not_found" }
  /** The caller is a Viewer: only Participants can edit the room. */
  | { ok: false; status: "viewer" }
  | { ok: false; status: "invalid"; errors: FieldErrors<"date"> }
  /** The room already has CANDIDATE_DATES_MAX (7) dates. */
  | { ok: false; status: "too_many_dates" };

/**
 * Add one Candidate Date to the room as the session's Participant. Adding a
 * date the room already has changes nothing and succeeds. Only one date per
 * call, so concurrent additions of different dates never overwrite each
 * other. Checks run room → session → input.
 */
export async function addCandidateDate(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  date: unknown,
): Promise<AddCandidateDateResult> {
  if (!(await findRoom(deps, roomId))) return { ok: false, status: "room_not_found" };
  if (!(await checkSession(deps, roomId, sessionToken))) return { ok: false, status: "viewer" };
  const validated = validateCandidateDate(date, kstToday(deps.clock()));
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };
  const value = validated.value;

  const result = await withLockedRoom(deps, roomId, async (tx, current) => {
    if (current.includes(value)) return { ok: true as const, candidateDates: current };
    if (current.length >= CANDIDATE_DATES_MAX)
      return { ok: false as const, status: "too_many_dates" as const };
    return {
      ok: true as const,
      candidateDates: await setCandidateDates(tx, roomId, [...current, value]),
    };
  });
  return result ?? { ok: false, status: "room_not_found" };
}

export type RemoveCandidateDateResult =
  | { ok: true; candidateDates: string[] }
  | { ok: false; status: "room_not_found" }
  /** The caller is a Viewer: only Participants can edit the room. */
  | { ok: false; status: "viewer" }
  | { ok: false; status: "invalid"; errors: FieldErrors<"date"> }
  /** The date is the room's only Candidate Date; a room keeps at least one. */
  | { ok: false; status: "last_date" };

/**
 * Remove one Candidate Date from the room as the session's Participant,
 * together with every Participant's Slots on that date, in one transaction
 * under the room row lock. Past dates may be removed; a date the room does
 * not have changes nothing and succeeds. Checks run room → session → input.
 */
export async function removeCandidateDate(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  date: unknown,
): Promise<RemoveCandidateDateResult> {
  if (!(await findRoom(deps, roomId))) return { ok: false, status: "room_not_found" };
  if (!(await checkSession(deps, roomId, sessionToken))) return { ok: false, status: "viewer" };
  const validated = validateCandidateDateToRemove(date);
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };
  const value = validated.value;

  const result = await withLockedRoom(deps, roomId, async (tx, current) => {
    if (!current.includes(value)) return { ok: true as const, candidateDates: current };
    if (current.length <= 1) return { ok: false as const, status: "last_date" as const };
    await deleteRoomAvailabilityOnDate(tx, roomId, value);
    return {
      ok: true as const,
      candidateDates: await setCandidateDates(
        tx,
        roomId,
        current.filter((d) => d !== value),
      ),
    };
  });
  return result ?? { ok: false, status: "room_not_found" };
}

/**
 * Room view for a room ID as seen with `sessionToken` (a Viewer without one),
 * or `null` if no such room exists.
 */
export async function getRoomView(
  deps: Deps,
  roomId: string,
  sessionToken?: string,
): Promise<RoomView | null> {
  const room = await findRoom(deps, roomId);
  if (!room) return null;
  const [participants, me, tasks, roomAvailability] = await Promise.all([
    listParticipants(deps, roomId),
    checkSession(deps, roomId, sessionToken),
    listTasks(deps, roomId),
    listRoomAvailability(deps, roomId),
  ]);
  const myAvailability = me ? await listAvailability(deps, me.id) : [];
  return {
    room,
    participants,
    me,
    myAvailability,
    tasks,
    slotAvailability: aggregateSlotAvailability(
      room,
      participants.map((p) => p.id),
      roomAvailability,
    ),
    bestWindows: bestWindows(room, roomAvailability),
  };
}
