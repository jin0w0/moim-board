"use client";

import { useState } from "react";
import type { Participant, SlotAvailability } from "@/lib/moim";
import { formatCandidateDate, formatMinute } from "@/lib/moim/format";
import { slotKey, slotStartMinutes, type SlotRange } from "@/lib/moim/slots";
import { SLOT_MINUTES } from "@/lib/moim/validation";

/** Most legend swatches shown; larger rooms get evenly spaced counts. */
const LEGEND_MAX_STEPS = 6;

/** Fill for a Slot where `count` of `total` Participants are available. */
function fill(count: number, total: number): string | undefined {
  if (total === 0 || count === 0) return undefined;
  // emerald-600 at an opacity proportional to count / total
  return `rgb(5 150 105 / ${count / total})`;
}

function legendCounts(total: number): number[] {
  if (total + 1 <= LEGEND_MAX_STEPS) return Array.from({ length: total + 1 }, (_, i) => i);
  const steps = LEGEND_MAX_STEPS - 1;
  return [...new Set(Array.from({ length: steps + 1 }, (_, i) => Math.round((total * i) / steps)))];
}

/**
 * The room's Heatmap: every Slot shaded by "available ÷ all Participants of
 * the room" (Participants who saved nothing count as unavailable), with a
 * legend. Hovering (mouse) or tapping a Slot shows who is and isn't
 * available then. Read-only; same for Participants and Viewers.
 */
export function Heatmap({
  range,
  participants,
  slotAvailability,
  meId,
}: {
  range: SlotRange;
  /** Every Participant of the room (the denominator), in entry order. */
  participants: Participant[];
  slotAvailability: SlotAvailability[];
  meId?: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  const total = participants.length;
  const bySlot = new Map(slotAvailability.map((s) => [slotKey(s), s]));
  const dates = range.candidateDates;
  const minutes = slotStartMinutes(range);
  const active = bySlot.get(hovered ?? pinned ?? "");

  const name = (p: Participant) => (p.id === meId ? `${p.nickname} (나)` : p.nickname);
  const availableIds = new Set(active?.participantIds);
  const available = participants.filter((p) => availableIds.has(p.id));
  const unavailable = participants.filter((p) => !availableIds.has(p.id));

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-semibold">전체 히트맵</h2>
        <p className="text-sm text-zinc-500">
          진할수록 많은 참여자가 가능합니다. 슬롯에 마우스를 올리거나 탭하면 명단을 볼 수 있습니다.
        </p>
      </div>
      {total === 0 ? (
        <p className="text-sm text-zinc-500">아직 입장한 참여자가 없습니다.</p>
      ) : (
        <ul aria-label="범례" className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
          {legendCounts(total).map((count) => (
            <li key={count} className="flex items-center gap-1">
              <span
                aria-hidden
                className="inline-block h-4 w-4 rounded-sm border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900"
                style={{ backgroundColor: fill(count, total) }}
              />
              <span className="tabular-nums">
                {count}/{total}명
              </span>
            </li>
          ))}
        </ul>
      )}
      <div
        className="max-h-[70vh] overflow-auto rounded-md border border-zinc-200 dark:border-zinc-800"
        onMouseLeave={() => setHovered(null)}
      >
        <table className="border-separate border-spacing-0 select-none text-sm">
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-20 bg-white dark:bg-zinc-950" />
              {dates.map((date) => (
                <th
                  key={date}
                  scope="col"
                  className="sticky top-0 z-10 min-w-20 bg-white px-2 py-2 font-medium whitespace-nowrap dark:bg-zinc-950"
                >
                  {formatCandidateDate(date)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {minutes.map((minute) => (
              <tr key={minute}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-white px-2 text-right align-top text-xs font-normal text-zinc-500 tabular-nums dark:bg-zinc-950"
                >
                  {formatMinute(minute)}
                </th>
                {dates.map((date) => {
                  const key = slotKey({ date, startMinute: minute });
                  const count = bySlot.get(key)?.participantIds.length ?? 0;
                  const isActive = key === (hovered ?? pinned);
                  return (
                    <td key={date} className="p-0">
                      <button
                        type="button"
                        aria-pressed={key === pinned}
                        aria-label={`${formatCandidateDate(date)} ${formatMinute(minute)} ${count}/${total}명 가능`}
                        onMouseEnter={() => setHovered(key)}
                        onFocus={() => setHovered(key)}
                        onBlur={() => setHovered(null)}
                        onClick={() => setPinned((prev) => (prev === key ? null : key))}
                        style={{ backgroundColor: fill(count, total) }}
                        className={`block h-8 w-full border-t border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 ${
                          isActive ? "outline-2 -outline-offset-2 outline-zinc-900 dark:outline-zinc-100" : ""
                        }`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div aria-live="polite" className="min-h-24 rounded-md bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
        {active ? (
          <div className="flex flex-col gap-2">
            <p className="font-medium">
              {formatCandidateDate(active.date)} {formatMinute(active.startMinute)}~
              {formatMinute(active.startMinute + SLOT_MINUTES)} ·{" "}
              <span className="tabular-nums">
                {available.length}/{total}명 가능
              </span>
            </p>
            <p>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">가능</span>{" "}
              {available.length ? available.map(name).join(", ") : "없음"}
            </p>
            <p>
              <span className="font-medium text-zinc-500">불가능</span>{" "}
              {unavailable.length ? unavailable.map(name).join(", ") : "없음"}
            </p>
          </div>
        ) : (
          <p className="text-zinc-500">슬롯을 고르면 가능한 사람과 불가능한 사람이 여기에 나옵니다.</p>
        )}
      </div>
    </section>
  );
}
