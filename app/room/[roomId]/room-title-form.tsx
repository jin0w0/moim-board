"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TITLE_MAX, validateTitle } from "@/lib/moim/validation";

const FAILED = "제목을 저장하지 못했습니다. 다시 시도해 주세요.";

/**
 * Title field of the room edit panel. Validates with the same rule as room
 * creation, saves via PATCH /api/rooms/:roomId, then reloads the room view.
 */
export function RoomTitleForm({ roomId, title }: { roomId: string; title: string }) {
  const router = useRouter();
  const [value, setValue] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const validated = validateTitle(value);
    if (!validated.ok) {
      setError(validated.errors.title ?? FAILED);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/rooms/${roomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: validated.value }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.error === "invalid") setError(data.errors?.title ?? FAILED);
        else if (data.error === "viewer") setError("입장한 참여자만 방을 수정할 수 있습니다.");
        else setError(FAILED);
      } else {
        setValue(validated.value);
      }
      router.refresh();
    } catch {
      setError(FAILED);
    }
    setPending(false);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1" noValidate>
      <label htmlFor="room-title" className="text-sm font-medium">
        제목
      </label>
      <div className="flex gap-2">
        <input
          id="room-title"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error !== null}
          aria-describedby="room-title-help"
          className="min-w-0 flex-1 rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          저장
        </button>
      </div>
      <p id="room-title-help" className={`text-sm ${error ? "text-red-600" : "text-zinc-500"}`}>
        {error ?? `${[...value.trim()].length}/${TITLE_MAX}자`}
      </p>
    </form>
  );
}
