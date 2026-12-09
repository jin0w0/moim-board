"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Participant } from "@/lib/moim";
import { formatKstTime } from "@/lib/moim/format";
import { useConfirmDiscardUnsaved } from "./unsaved-changes";
import {
  NICKNAME_MAX,
  PIN_LENGTH,
  validateEntry,
  type EntryField,
  type FieldErrors,
} from "@/lib/moim/validation";
import { LOCK_MINUTES, MAX_FAILED_ATTEMPTS, MAX_PARTICIPANTS } from "@/lib/moim/entry-policy";

/**
 * Entry form for a Viewer, or "○○로 입장함 · 나가기" for a Participant.
 * After entering or leaving it refreshes the room page so the server
 * re-renders the room view with the new session cookie.
 */
export function EntryPanel({ roomId, me }: { roomId: string; me: Participant | null }) {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [pin, setPin] = useState("");
  const [errors, setErrors] = useState<FieldErrors<EntryField>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const confirmDiscardUnsaved = useConfirmDiscardUnsaved();

  const endpoint = `/api/rooms/${roomId}/session`;

  async function onEnter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const validated = validateEntry({ nickname, pin });
    if (!validated.ok) {
      setErrors(validated.errors);
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated.value),
      });
      if (response.ok) {
        setNickname("");
        setPin("");
        router.refresh();
      } else {
        const data = await response.json().catch(() => ({}));
        if (data.errors) setErrors(data.errors);
        else setMessage(entryErrorMessage(data));
      }
    } catch {
      setMessage("입장하지 못했습니다. 다시 시도해 주세요.");
    }
    setPending(false);
  }

  async function onLeave() {
    if (!confirmDiscardUnsaved()) return;
    setPending(true);
    try {
      await fetch(endpoint, { method: "DELETE" });
      router.refresh();
    } catch {
      // The cookie is unchanged; the page still shows the Participant.
    }
    setPending(false);
  }

  if (me) {
    return (
      <section className="flex flex-wrap items-center gap-2 rounded-md bg-zinc-100 px-4 py-3 dark:bg-zinc-900">
        <p>
          <strong className="font-semibold break-all">{me.nickname}</strong>로 입장함
        </p>
        <span aria-hidden className="text-zinc-400">
          ·
        </span>
        <button
          type="button"
          onClick={onLeave}
          disabled={pending}
          className="text-sm text-zinc-600 underline underline-offset-2 disabled:opacity-50 dark:text-zinc-400"
        >
          나가기
        </button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
      <div>
        <h2 className="font-semibold">입장하기</h2>
        <p className="text-sm text-zinc-500">
          처음이면 닉네임과 PIN을 정해 입장하고, 다시 왔다면 같은 닉네임과 PIN을 입력하세요.
          입장하기 전에는 보기만 할 수 있습니다.
        </p>
      </div>
      <form onSubmit={onEnter} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="nickname" className="text-sm font-medium">
            닉네임 ({NICKNAME_MAX}자 이하)
          </label>
          <input
            id="nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoComplete="nickname"
            className={inputClass}
          />
          {errors.nickname && (
            <p role="alert" className="text-sm text-red-600">
              {errors.nickname}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1 sm:w-32">
          <label htmlFor="pin" className="text-sm font-medium">
            PIN (숫자 {PIN_LENGTH}자리)
          </label>
          <input
            id="pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={PIN_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className={inputClass}
          />
          {errors.pin && (
            <p role="alert" className="text-sm text-red-600">
              {errors.pin}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="h-11 shrink-0 rounded-md bg-zinc-900 px-5 font-semibold text-white disabled:opacity-50 sm:mt-6 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "입장 중…" : "입장"}
        </button>
      </form>
      {message && (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      )}
    </section>
  );
}

/** The message for a refused entry response body from the session route. */
function entryErrorMessage(data: {
  error?: string;
  remainingAttempts?: number;
  lockedUntil?: string;
}): string {
  switch (data.error) {
    case "wrong_pin":
      return typeof data.remainingAttempts === "number"
        ? `PIN이 맞지 않습니다. ${data.remainingAttempts}번 더 틀리면 ${LOCK_MINUTES}분 동안 입장이 잠깁니다.`
        : "PIN이 맞지 않습니다.";
    case "locked":
      return data.lockedUntil
        ? `PIN을 ${MAX_FAILED_ATTEMPTS}번 틀려 입장이 잠겼습니다. ${formatKstTime(data.lockedUntil)} 이후에 다시 시도해 주세요.`
        : `PIN을 ${MAX_FAILED_ATTEMPTS}번 틀려 입장이 잠겼습니다. 잠시 후 다시 시도해 주세요.`;
    case "room_full":
      return `방이 가득 찼습니다. 한 방에는 ${MAX_PARTICIPANTS}명까지 입장할 수 있습니다.`;
    default:
      return "입장하지 못했습니다. 다시 시도해 주세요.";
  }
}

const inputClass =
  "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900";
