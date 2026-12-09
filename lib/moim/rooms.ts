import { eq } from "drizzle-orm";
import { customAlphabet } from "nanoid";
import { rooms } from "@/lib/db/schema";
import { listAvailability, listRoomAvailability } from "./availability";
import { bestWindows, type BestWindow } from "./best-windows";
import type { Deps } from "./context";
import { checkSession, listParticipants, type Participant } from "./participants";
import { aggregateSlotAvailability, type SlotAvailability } from "./slot-availability";
import type { Slot } from "./slots";
import { listTasks, type Task } from "./tasks";
import {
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
