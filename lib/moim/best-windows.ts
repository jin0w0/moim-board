/**
 * Best Window calculation (GLOSSARY "최적 시간", PRD 5.3). Pure and
 * client-safe.
 */
import { roomSlots, slotKey, type Slot, type SlotRange } from "./slots";
import { SLOT_MINUTES } from "./validation";

/** A run of consecutive Slots on one date with the same number of available Participants. */
export type BestWindow = {
  date: string;
  startMinute: number;
  /** Exclusive: the minute the last Slot ends. */
  endMinute: number;
  availableCount: number;
};

export const BEST_WINDOW_LIMIT = 3;

/**
 * The top Best Windows of a room.
 *
 * 1. Within one date, consecutive Slots with the same available count (by
 *    count only, not by who) form one window; a new date always starts a new one.
 * 2. Windows with 0 available are dropped.
 * 3. Sorted by available count desc, then length desc, then earliest date and
 *    time; the first `limit` are returned.
 *
 * `availability` holds every Participant's saved Slots (one entry per
 * Participant per Slot); Slots outside the room are ignored.
 */
export function bestWindows(
  range: SlotRange,
  availability: Slot[],
  limit = BEST_WINDOW_LIMIT,
): BestWindow[] {
  const counts = new Map<string, number>();
  for (const slot of availability) {
    const key = slotKey(slot);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const windows: BestWindow[] = [];
  let current: BestWindow | null = null;
  for (const slot of roomSlots(range)) {
    const count = counts.get(slotKey(slot)) ?? 0;
    if (
      current &&
      current.date === slot.date &&
      current.endMinute === slot.startMinute &&
      current.availableCount === count
    ) {
      current.endMinute += SLOT_MINUTES;
    } else {
      current = {
        date: slot.date,
        startMinute: slot.startMinute,
        endMinute: slot.startMinute + SLOT_MINUTES,
        availableCount: count,
      };
      windows.push(current);
    }
  }

  return windows
    .filter((w) => w.availableCount > 0)
    .sort(
      (a, b) =>
        b.availableCount - a.availableCount ||
        b.endMinute - b.startMinute - (a.endMinute - a.startMinute) ||
        (a.date === b.date ? a.startMinute - b.startMinute : a.date < b.date ? -1 : 1),
    )
    .slice(0, limit);
}
