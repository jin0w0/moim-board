"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { formatCandidateDate, formatMinute } from "@/lib/moim/format";
import {
  CANDIDATE_DATES_MAX,
  TITLE_MAX,
  validateCreateRoom,
  type CreateRoomField,
  type FieldErrors,
} from "@/lib/moim/validation";
import { SLOT_MINUTES } from "@/lib/moim/slots";
import { DAY_MINUTES, kstToday } from "@/lib/moim/time";

const MINUTE_OPTIONS = Array.from(
  { length: DAY_MINUTES / SLOT_MINUTES + 1 },
  (_, i) => i * SLOT_MINUTES,
);

const noopSubscribe = () => () => {};

/** Today in KST, read on the client only (undefined during SSR). */
function useKstToday(): string | undefined {
  return useSyncExternalStore(
    noopSubscribe,
    () => kstToday(new Date()),
    () => undefined,
  );
}

export function CreateRoomForm() {
  const router = useRouter();
  const today = useKstToday();
  const [title, setTitle] = useState("");
  const [pickedDate, setPickedDate] = useState("");
  const [candidateDates, setCandidateDates] = useState<string[]>([]);
  const [startMinute, setStartMinute] = useState(9 * 60);
  const [endMinute, setEndMinute] = useState(18 * 60);
  const [errors, setErrors] = useState<FieldErrors<CreateRoomField>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function addDate() {
    if (!pickedDate || candidateDates.includes(pickedDate)) return;
    setCandidateDates([...candidateDates, pickedDate].sort());
    setPickedDate("");
  }

  function removeDate(date: string) {
    setCandidateDates(candidateDates.filter((d) => d !== date));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    const input = { title, candidateDates, startMinute, endMinute };
    const validated = validateCreateRoom(input, kstToday(new Date()));
    if (!validated.ok) {
      setErrors(validated.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await response.json();
      if (response.ok) {
        router.push(`/room/${data.roomId}`);
        return;
      }
      if (data.errors) setErrors(data.errors);
      else setSubmitError("방을 만들지 못했습니다. 다시 시도해 주세요.");
    } catch {
      setSubmitError("방을 만들지 못했습니다. 다시 시도해 주세요.");
    }
    setSubmitting(false);
  }

  const canAddDate =
    pickedDate !== "" &&
    !candidateDates.includes(pickedDate) &&
    candidateDates.length < CANDIDATE_DATES_MAX;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <Field label="제목" htmlFor="title" error={errors.title}>
        <input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 캡스톤 디자인 3조"
          className={inputClass}
        />
        <p className="text-sm text-zinc-500">{`${[...title.trim()].length}/${TITLE_MAX}자`}</p>
      </Field>

      <Field
        label={`후보 날짜 (최대 ${CANDIDATE_DATES_MAX}개)`}
        htmlFor="candidate-date"
        error={errors.candidateDates}
      >
        <div className="flex gap-2">
          <input
            id="candidate-date"
            type="date"
            min={today}
            value={pickedDate}
            onChange={(e) => setPickedDate(e.target.value)}
            className={inputClass}
          />
          <button
            type="button"
            onClick={addDate}
            disabled={!canAddDate}
            className="shrink-0 rounded-md border border-zinc-300 px-4 disabled:opacity-40 dark:border-zinc-700"
          >
            추가
          </button>
        </div>
        {candidateDates.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {candidateDates.map((date) => (
              <li
                key={date}
                className="flex items-center gap-1 rounded-full bg-zinc-100 py-1 pr-1 pl-3 text-sm dark:bg-zinc-800"
              >
                {formatCandidateDate(date)}
                <button
                  type="button"
                  onClick={() => removeDate(date)}
                  aria-label={`${formatCandidateDate(date)} 빼기`}
                  className="rounded-full px-2 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </Field>

      <Field label="시간 범위 (한국 시간)" htmlFor="start-minute" error={errors.timeRange}>
        <div className="flex items-center gap-2">
          <MinuteSelect id="start-minute" value={startMinute} onChange={setStartMinute} />
          <span>~</span>
          <MinuteSelect
            id="end-minute"
            label="종료 시각"
            value={endMinute}
            onChange={setEndMinute}
          />
        </div>
      </Field>

      {submitError && <p className="text-sm text-red-600">{submitError}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="h-12 rounded-md bg-zinc-900 font-semibold text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {submitting ? "만드는 중…" : "방 만들기"}
      </button>
    </form>
  );
}

const inputClass =
  "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900";

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

function MinuteSelect({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label?: string;
  value: number;
  onChange: (minute: number) => void;
}) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={inputClass}
    >
      {MINUTE_OPTIONS.map((minute) => (
        <option key={minute} value={minute}>
          {formatMinute(minute)}
        </option>
      ))}
    </select>
  );
}
