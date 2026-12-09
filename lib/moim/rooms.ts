import { eq } from "drizzle-orm";
import { customAlphabet } from "nanoid";
import { rooms } from "@/lib/db/schema";
import type { Deps } from "./context";
import {
  kstToday,
  validateCreateRoom,
  type CreateRoomField,
  type FieldErrors,
} from "./validation";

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
  | { ok: false; errors: FieldErrors<CreateRoomField> };

export type RoomView = {
  room: Room;
};

export async function createRoom(
  deps: Deps,
  input: unknown,
): Promise<CreateRoomResult> {
  const now = deps.clock();
  const validated = validateCreateRoom(input, kstToday(now));
  if (!validated.ok) return validated;

  const id = newRoomId();
  await deps.db.insert(rooms).values({ id, ...validated.value, createdAt: now });
  return { ok: true, roomId: id };
}

/** Room view for a room ID, or `null` if no such room exists. */
export async function getRoomView(
  deps: Deps,
  roomId: string,
): Promise<RoomView | null> {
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
  return { room: { ...row, candidateDates: [...row.candidateDates].sort() } };
}
