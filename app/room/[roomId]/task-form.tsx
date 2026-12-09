"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Participant } from "@/lib/moim";
import {
  TASK_CONTENT_MAX,
  validateCreateTask,
  type CreateTaskField,
  type FieldErrors,
} from "@/lib/moim/validation";

/**
 * "Create task" form, shown to Participants only. The Assignee defaults to
 * the current Participant; the due date is optional (past dates allowed).
 * Refreshes the room page after a successful create.
 */
export function TaskForm({
  roomId,
  participants,
  me,
}: {
  roomId: string;
  participants: Participant[];
  me: Participant;
}) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [assigneeId, setAssigneeId] = useState(me.id);
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<FieldErrors<CreateTaskField>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const validated = validateCreateTask({ content, assigneeId, dueDate });
    if (!validated.ok) {
      setErrors(validated.errors);
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const response = await fetch(`/api/rooms/${roomId}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated.value),
      });
      if (response.ok) {
        setContent("");
        setDueDate("");
        router.refresh();
      } else {
        const data = await response.json().catch(() => ({}));
        if (data.errors) setErrors(data.errors);
        else if (data.error === "viewer") {
          setMessage("입장한 참여자만 할 일을 등록할 수 있습니다.");
          router.refresh();
        } else setMessage("할 일을 등록하지 못했습니다. 다시 시도해 주세요.");
      }
    } catch {
      setMessage("할 일을 등록하지 못했습니다. 다시 시도해 주세요.");
    }
    setPending(false);
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-3 rounded-md border border-zinc-200 p-4 dark:border-zinc-800"
    >
      <h3 className="font-semibold">할 일 등록</h3>
      <div className="flex flex-col gap-1">
        <label htmlFor="task-content" className="text-sm font-medium">
          내용 ({TASK_CONTENT_MAX}자 이하)
        </label>
        <input
          id="task-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className={inputClass}
        />
        {errors.content && (
          <p role="alert" className="text-sm text-red-600">
            {errors.content}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="task-assignee" className="text-sm font-medium">
            담당자
          </label>
          <select
            id="task-assignee"
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className={inputClass}
          >
            {participants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nickname}
                {p.id === me.id ? " (나)" : ""}
              </option>
            ))}
          </select>
          <p className="text-xs text-zinc-500">
            아직 입장하지 않은 팀원은 목록에 없습니다. 먼저 입장해 달라고 알려 주세요.
          </p>
          {errors.assigneeId && (
            <p role="alert" className="text-sm text-red-600">
              {errors.assigneeId}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1 sm:w-48">
          <label htmlFor="task-due" className="text-sm font-medium">
            마감일 (선택)
          </label>
          <input
            id="task-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={inputClass}
          />
          {errors.dueDate && (
            <p role="alert" className="text-sm text-red-600">
              {errors.dueDate}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={pending}
          className="h-11 shrink-0 rounded-md bg-zinc-900 px-5 font-semibold text-white disabled:opacity-50 sm:mt-6 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {pending ? "등록 중…" : "등록"}
        </button>
      </div>
      {message && (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      )}
    </form>
  );
}

const inputClass =
  "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900";
