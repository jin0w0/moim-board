"use client";

import { useState } from "react";
import type { Room } from "@/lib/moim";
import { formatCandidateDate } from "@/lib/moim/format";
import { CandidateDateAddForm } from "./candidate-date-add-form";
import { RoomTitleForm } from "./room-title-form";

/**
 * The room info `편집` button and the panel it opens. Rendered by the room
 * page for Participants only (Viewers never see it, ADR 0002). Each section
 * saves on its own and reloads the room view; the time range is not editable.
 */
export function RoomEditPanel({ room }: { room: Room }) {
  const [open, setOpen] = useState(false);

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
            {/* Per-date `×` remove controls go on the chips (room-editing 03). */}
            <ul className="flex flex-wrap gap-2">
              {room.candidateDates.map((date) => (
                <li
                  key={date}
                  className="rounded-full bg-zinc-100 px-3 py-1 text-sm dark:bg-zinc-800"
                >
                  {formatCandidateDate(date)}
                </li>
              ))}
            </ul>
            <CandidateDateAddForm roomId={room.id} dateCount={room.candidateDates.length} />
          </section>
        </div>
      )}
    </div>
  );
}
