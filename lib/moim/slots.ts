/**
 * Slot generation for a room. Pure and client-safe: the "my availability"
 * grid, the heatmap and the best-window calculation all lay out the same
 * Slots from here.
 *
 * A Slot is one 30-minute slot of the time range: a candidate date ("YYYY-MM-DD", KST) and the
 * minute (since midnight KST) it starts at.
 */
/** Length of one Slot in minutes. */
export const SLOT_MINUTES = 30;

export type Slot = { date: string; startMinute: number };

/** The part of a room that decides its Slots. */
export type SlotRange = {
  candidateDates: string[];
  startMinute: number;
  endMinute: number;
};

/** Start minutes of the rows (30-minute slots) within the room's time range. */
export function slotStartMinutes(range: Pick<SlotRange, "startMinute" | "endMinute">): number[] {
  const minutes: number[] = [];
  for (let m = range.startMinute; m < range.endMinute; m += SLOT_MINUTES) minutes.push(m);
  return minutes;
}

/** Every Slot of the room: dates ascending, then start minute ascending. */
export function roomSlots(range: SlotRange): Slot[] {
  const minutes = slotStartMinutes(range);
  return [...range.candidateDates]
    .sort()
    .flatMap((date) => minutes.map((startMinute) => ({ date, startMinute })));
}

/** A stable string key for a Slot ("2026-03-03@540"), for Sets and Maps. */
export function slotKey(slot: Slot): string {
  return `${slot.date}@${slot.startMinute}`;
}

/** The Slot a `slotKey` was made from. */
export function parseSlotKey(key: string): Slot {
  const at = key.lastIndexOf("@");
  return { date: key.slice(0, at), startMinute: Number(key.slice(at + 1)) };
}

/** Whether a Slot falls on a candidate date, inside the range, on a 30-minute boundary. */
export function isRoomSlot(range: SlotRange, slot: Slot): boolean {
  return (
    range.candidateDates.includes(slot.date) &&
    Number.isInteger(slot.startMinute) &&
    slot.startMinute >= range.startMinute &&
    slot.startMinute + SLOT_MINUTES <= range.endMinute &&
    (slot.startMinute - range.startMinute) % SLOT_MINUTES === 0
  );
}

/**
 * Reads untrusted input as a list of this room's Slots, without duplicates.
 * Returns `null` if it is not a list or any entry is not a Slot of the room.
 */
export function parseRoomSlots(range: SlotRange, input: unknown): Slot[] | null {
  if (!Array.isArray(input)) return null;
  const byKey = new Map<string, Slot>();
  for (const raw of input) {
    if (typeof raw !== "object" || raw === null) return null;
    const { date, startMinute } = raw as Record<string, unknown>;
    if (typeof date !== "string" || typeof startMinute !== "number") return null;
    const slot = { date, startMinute };
    if (!isRoomSlot(range, slot)) return null;
    byKey.set(slotKey(slot), slot);
  }
  return [...byKey.values()];
}

/** Sorts Slots by date, then start minute (returns a new array). */
export function sortSlots(slots: Slot[]): Slot[] {
  return [...slots].sort((a, b) =>
    a.date === b.date ? a.startMinute - b.startMinute : a.date < b.date ? -1 : 1,
  );
}
