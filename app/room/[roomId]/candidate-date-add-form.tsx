"use client";

import { useState, type FormEvent } from "react";
import { kstToday } from "@/lib/moim/time";
import { CANDIDATE_DATES_MAX, validateCandidateDate } from "@/lib/moim/validation";
import { TOO_MANY_DATES_MESSAGE, useRoomRequest } from "./room-request";

const FAILED = "날짜를 추가하지 못했습니다. 다시 시도해 주세요.";

/**
 * `날짜 추가` of the room edit panel: a date picker limited to today (KST)
 * or later, disabled with the reason once the room has the maximum number of
 * dates. Adds one date via POST /api/rooms/:roomId/candidate-dates, then
 * reloads the room view. Only mounted while the edit panel is open.
 */
export function CandidateDateAddForm({
  roomId,
  dateCount,
}: {
  roomId: string;
  dateCount: number;
}) {
  const send = useRoomRequest();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const today = kstToday(new Date());
  const full = dateCount >= CANDIDATE_DATES_MAX;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const validated = validateCandidateDate(value, today);
    if (!validated.ok) {
      setError(validated.errors.date ?? FAILED);
      return;
    }
    setPending(true);
    setError(null);
    const result = await send(
      "POST",
      `/api/rooms/${roomId}/candidate-dates`,
      { date: validated.value },
      { failed: FAILED },
    );
    if (result.ok) setValue("");
    else setError(result.message);
    setPending(false);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1" noValidate>
      <label htmlFor="candidate-date-add" className="sr-only">
        추가할 날짜
      </label>
      <div className="flex gap-2">
        <input
          id="candidate-date-add"
          type="date"
          min={today}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={full}
          aria-invalid={error !== null}
          aria-describedby="candidate-date-add-help"
          className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-2 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={full || pending || value === ""}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          날짜 추가
        </button>
      </div>
      <p
        id="candidate-date-add-help"
        className={`text-sm ${error ? "text-red-600" : "text-zinc-500"}`}
      >
        {error ?? (full ? TOO_MANY_DATES_MESSAGE : "오늘 이후 날짜를 하나 고르세요.")}
      </p>
    </form>
  );
}
