/**
 * Per-Slot aggregation of a room's Availability: who is available in each
 * Slot. Pure and client-safe; the heatmap derives colour and slot detail
 * from it.
 */
import { roomSlots, slotKey, type Slot, type SlotRange } from "./slots";

/** One Slot of the room and the IDs of the Participants available then. */
export type SlotAvailability = Slot & { participantIds: string[] };

/** One saved Slot of one Participant. */
export type ParticipantSlot = Slot & { participantId: string };

/**
 * Every Slot of the room (dates, then start minute, ascending), each with the
 * available Participant IDs in `participantOrder` order. Saved Slots outside
 * the room or of unknown Participants are ignored.
 */
export function aggregateSlotAvailability(
  range: SlotRange,
  participantOrder: string[],
  saved: ParticipantSlot[],
): SlotAvailability[] {
  const rank = new Map(participantOrder.map((id, i) => [id, i]));
  const bySlot = new Map<string, string[]>();
  for (const s of saved) {
    if (!rank.has(s.participantId)) continue;
    const key = slotKey(s);
    const ids = bySlot.get(key);
    if (ids) ids.push(s.participantId);
    else bySlot.set(key, [s.participantId]);
  }
  return roomSlots(range).map((slot) => ({
    ...slot,
    participantIds: (bySlot.get(slotKey(slot)) ?? []).sort(
      (a, b) => rank.get(a)! - rank.get(b)!,
    ),
  }));
}
