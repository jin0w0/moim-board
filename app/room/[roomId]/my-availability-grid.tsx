"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { formatCandidateDate, formatMinute } from "@/lib/moim/format";
import { slotKey, slotStartMinutes, type Slot, type SlotRange } from "@/lib/moim/slots";
import { useReportUnsavedChanges } from "./unsaved-changes";

type DragMode = "paint" | "erase";

const DATES_CHANGED = "방의 후보 날짜가 바뀌었습니다. 다시 확인해 주세요";

/** The Slot keys of `keys` whose date is one of `dates`. */
function keepDates(keys: Set<string>, dates: string[]): Set<string> {
  const kept = [...keys].filter((key) => dates.includes(key.split("@")[0]));
  return kept.length === keys.size ? keys : new Set(kept);
}

/**
 * "내 가능 시간" grid for a Participant: columns are candidate dates, rows are
 * 30-minute Slots. Mouse: drag paints (starting on an empty Slot) or erases
 * (starting on a marked one). Touch/pen/keyboard: each tap toggles one Slot,
 * and dragging scrolls. Nothing is saved until `저장`; unsaved changes are
 * shown and leaving the page warns.
 *
 * Mount with `key={participantId}` so a different Participant starts fresh;
 * later prop updates (router.refresh) don't overwrite local edits, except
 * that Slots on a date no longer in the room are dropped.
 */
export function MyAvailabilityGrid({
  roomId,
  range,
  initial,
}: {
  roomId: string;
  range: SlotRange;
  initial: Slot[];
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(() => new Set(initial.map(slotKey)));
  const [selected, setSelected] = useState(saved);
  const [drag, setDrag] = useState<DragMode | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const lastPointerType = useRef<string | null>(null);

  // A refreshed room view without some date (removed by someone else, which
  // also deleted its saved Slots): drop only that date's Slots, saved and
  // unsaved; edits on the other dates stay. Adjusted during render so the
  // grid never shows a stale date.
  const datesKey = range.candidateDates.join(",");
  const [prevDatesKey, setPrevDatesKey] = useState(datesKey);
  if (datesKey !== prevDatesKey) {
    setPrevDatesKey(datesKey);
    setSaved((prev) => keepDates(prev, range.candidateDates));
    setSelected((prev) => keepDates(prev, range.candidateDates));
  }

  const dirty = selected.size !== saved.size || [...selected].some((k) => !saved.has(k));
  const dates = range.candidateDates;
  const minutes = slotStartMinutes(range);
  useReportUnsavedChanges(dirty);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = ""; // older browsers need it set
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (!drag) return;
    const stop = () => setDrag(null);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [drag]);

  function apply(key: string, mode: DragMode) {
    setSelected((prev) => {
      if (prev.has(key) === (mode === "paint")) return prev;
      const next = new Set(prev);
      if (mode === "paint") next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>, key: string) {
    lastPointerType.current = event.pointerType;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    event.preventDefault(); // no text selection while dragging
    const mode: DragMode = selected.has(key) ? "erase" : "paint";
    setDrag(mode);
    apply(key, mode);
  }

  function onPointerEnter(key: string) {
    if (drag) apply(key, drag);
  }

  // Taps (touch/pen) and keyboard activation toggle; mouse already acted on pointerdown.
  function onClick(key: string) {
    const wasMouse = lastPointerType.current === "mouse";
    lastPointerType.current = null;
    if (wasMouse) return;
    apply(key, selected.has(key) ? "erase" : "paint");
  }

  async function onSave() {
    setPending(true);
    setMessage(null);
    const snapshot = selected;
    const slots = [...snapshot].map((key) => {
      const [date, minute] = key.split("@");
      return { date, startMinute: Number(minute) };
    });
    try {
      const response = await fetch(`/api/rooms/${roomId}/availability`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slots }),
      });
      const data = response.ok ? null : await response.json().catch(() => ({}));
      if (response.ok) {
        setSaved(snapshot);
        router.refresh();
      } else if (data?.error === "invalid") {
        // Only out-of-room Slots make a grid save invalid: a date was removed
        // since the last refresh. Reloading drops that date's Slots (above).
        setMessage(DATES_CHANGED);
        router.refresh();
      } else if (data?.error === "viewer") {
        setMessage("입장한 참여자만 저장할 수 있습니다. 다시 입장해 주세요.");
      } else {
        setMessage("저장하지 못했습니다. 다시 시도해 주세요.");
      }
    } catch {
      setMessage("저장하지 못했습니다. 다시 시도해 주세요.");
    }
    setPending(false);
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">내 가능 시간</h2>
          <p className="text-sm text-zinc-500">
            가능한 시간을 칠하세요. 데스크톱은 드래그, 모바일은 탭으로 고릅니다.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {dirty && (
            <span role="status" className="text-sm font-medium text-amber-600">
              저장하지 않은 변경이 있습니다
            </span>
          )}
          <button
            type="button"
            onClick={onSave}
            disabled={pending || !dirty}
            className="h-10 rounded-md bg-zinc-900 px-5 font-semibold text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {pending ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>
      {message && (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      )}
      <div className="max-h-[70vh] overflow-auto rounded-md border border-zinc-200 dark:border-zinc-800">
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
                  const on = selected.has(key);
                  return (
                    <td key={date} className="p-0">
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`${formatCandidateDate(date)} ${formatMinute(minute)}`}
                        onPointerDown={(e) => onPointerDown(e, key)}
                        onPointerEnter={() => onPointerEnter(key)}
                        onClick={() => onClick(key)}
                        className={`block h-8 w-full border-t border-l border-zinc-200 dark:border-zinc-800 ${
                          on
                            ? "bg-emerald-500 dark:bg-emerald-600"
                            : "bg-white hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800"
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
    </section>
  );
}
