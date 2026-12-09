"use client";

import { useMemo, useState } from "react";
import type { Room, SlotAvailability } from "@/lib/moim";
import { formatCandidateDate } from "@/lib/moim/format";
import { CandidateDateAddForm } from "./candidate-date-add-form";
import { CandidateDateRemoveButton } from "./candidate-date-remove-button";
import { LAST_DATE_MESSAGE } from "./room-request";
import { RoomTitleForm } from "./room-title-form";

/** Distinct Participants with at least one saved Slot, per date. */
function participantCountsByDate(slotAvailability: SlotAvailability[]): Map<string, number> {
  const ids = new Map<string, Set<string>>();
  for (const slot of slotAvailability) {
    const set = ids.get(slot.date) ?? new Set<string>();
    for (const id of slot.participantIds) set.add(id);
    ids.set(slot.date, set);
  }
  return new Map([...ids].map(([date, set]) => [date, set.size]));
}

/**
 * The room info `편집` button and the panel it opens. Rendered by the room
 * page for Participants only (Viewers never see it, ADR 0002). Each section
 * saves on its own and reloads the room view; the time range is not editable.
 * `slotAvailability` (from the room view) gives the per-date counts for the
 * Candidate Date removal confirm.
 */
export function RoomEditPanel({
  room,
  slotAvailability,
}: {
  room: Room;
  slotAvailability: SlotAvailability[];
}) {
  const [open, setOpen] = useState(false);
  const counts = useMemo(() => participantCountsByDate(slotAvailability), [slotAvailability]);
  const hasOneDate = room.candidateDates.length <= 1;

  return (
    <div className="flex flex-col gap-3">
      <div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="room-edit-panel"
          className="rounded-md border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {open ? "편집 닫기" : "편집"}
        </button>
      </div>
      {open && (
        <div
          id="room-edit-panel"
          className="flex flex-col gap-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
        >
          {/* key: a title saved elsewhere resets the field on refresh. */}
          <RoomTitleForm key={room.title} roomId={room.id} title={room.title} />
          <section aria-labelledby="room-edit-dates" className="flex flex-col gap-1">
            <h3 id="room-edit-dates" className="text-sm font-medium">
              후보 날짜
            </h3>
            <ul className="flex flex-wrap gap-2">
              {room.candidateDates.map((date) => (
                <li
                  key={date}
                  className="flex items-center gap-1 rounded-full bg-zinc-100 py-1 pr-1 pl-3 text-sm dark:bg-zinc-800"
                >
                  {formatCandidateDate(date)}
                  <CandidateDateRemoveButton
                    roomId={room.id}
                    date={date}
                    participantCount={counts.get(date) ?? 0}
                    isLast={hasOneDate}
                  />
                </li>
              ))}
            </ul>
            {hasOneDate && (
              <p id="room-edit-last-date" className="text-sm text-zinc-500">
                {LAST_DATE_MESSAGE}
              </p>
            )}
            <CandidateDateAddForm roomId={room.id} dateCount={room.candidateDates.length} />
          </section>
        </div>
      )}
    </div>
  );
}
