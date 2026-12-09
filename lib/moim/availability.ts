import { and, asc, eq, inArray } from "drizzle-orm";
import { availabilities, participants } from "@/lib/db/schema";
import type { Deps, Tx } from "./context";
import { checkSession } from "./participants";
import { findRoom } from "./rooms";
import type { ParticipantSlot } from "./slot-availability";
import { parseRoomSlots, type Slot } from "./slots";

export type SaveAvailabilityResult =
  | { ok: true }
  /** No Participant session for this room. */
  | { ok: false; status: "viewer" }
  | { ok: false; status: "room_not_found" }
  /** Not a list of Slots, or some Slot is outside the room's dates and time range. */
  | { ok: false; status: "invalid" };

/**
 * Save availability: replaces all of the session Participant's Slots with
 * `input`, atomically. All-or-nothing: one out-of-room Slot rejects the save.
 */
export async function saveAvailability(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  input: unknown,
): Promise<SaveAvailabilityResult> {
  const room = await findRoom(deps, roomId);
  if (!room) return { ok: false, status: "room_not_found" };
  const me = await checkSession(deps, roomId, sessionToken);
  if (!me) return { ok: false, status: "viewer" };
  const slots = parseRoomSlots(room, input);
  if (!slots) return { ok: false, status: "invalid" };
  await deps.db.transaction(async (tx) => {
    await tx.delete(availabilities).where(eq(availabilities.participantId, me.id));
    if (slots.length > 0) {
      await tx
        .insert(availabilities)
        .values(slots.map((s) => ({ participantId: me.id, ...s })));
    }
  });
  return { ok: true };
}

/** A Participant's saved Slots, by date then start minute. */
export async function listAvailability(deps: Deps, participantId: string): Promise<Slot[]> {
  return deps.db
    .select({ date: availabilities.date, startMinute: availabilities.startMinute })
    .from(availabilities)
    .where(eq(availabilities.participantId, participantId))
    .orderBy(asc(availabilities.date), asc(availabilities.startMinute));
}

/** Deletes every room Participant's Slots on `date`, inside the caller's transaction. */
export async function deleteRoomAvailabilityOnDate(
  tx: Tx,
  roomId: string,
  date: string,
): Promise<void> {
  const roomParticipantIds = tx
    .select({ id: participants.id })
    .from(participants)
    .where(eq(participants.roomId, roomId));
  await tx
    .delete(availabilities)
    .where(
      and(
        eq(availabilities.date, date),
        inArray(availabilities.participantId, roomParticipantIds),
      ),
    );
}

/** Every saved Slot of every Participant in the room. */
export async function listRoomAvailability(
  deps: Deps,
  roomId: string,
): Promise<ParticipantSlot[]> {
  return deps.db
    .select({
      participantId: availabilities.participantId,
      date: availabilities.date,
      startMinute: availabilities.startMinute,
    })
    .from(availabilities)
    .innerJoin(participants, eq(participants.id, availabilities.participantId))
    .where(eq(participants.roomId, roomId));
}
