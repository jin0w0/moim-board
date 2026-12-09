"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Task } from "@/lib/moim";
import { TASK_STATUS_LABEL } from "@/lib/moim/format";
import { nextTaskStatus } from "@/lib/moim/task-status";

const FAILED = "요청을 처리하지 못했습니다. 다시 시도해 주세요.";

/**
 * Row actions for a Participant: the status button (cycles todo → doing →
 * done → todo; the screen computes the target and the server writes it as-is)
 * and delete (after a confirm dialog). If the Task was already deleted
 * elsewhere, a notice is shown and the list reloads.
 */
export function TaskActions({ roomId, task }: { roomId: string; task: Task }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const target = nextTaskStatus(task.status);

  async function send(init: RequestInit) {
    setPending(true);
    try {
      const response = await fetch(`/api/rooms/${roomId}/tasks/${task.id}`, init);
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data.error === "task_not_found") window.alert("이미 삭제된 할 일입니다.");
        else if (data.error === "viewer") window.alert("입장한 참여자만 할 일을 바꿀 수 있습니다.");
        else window.alert(FAILED);
      }
      router.refresh();
    } catch {
      window.alert(FAILED);
    }
    setPending(false);
  }

  function onCycle() {
    void send({
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: target }),
    });
  }

  function onDelete() {
    if (!window.confirm(`"${task.content}" 할 일을 삭제할까요?`)) return;
    void send({ method: "DELETE" });
  }

  return (
    <>
      <button
        type="button"
        onClick={onCycle}
        disabled={pending}
        aria-label={`상태를 ${TASK_STATUS_LABEL[target]}(으)로 바꾸기`}
        className="rounded-md border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
      >
        → {TASK_STATUS_LABEL[target]}
      </button>
      <button
        type="button"
        onClick={onDelete}
        disabled={pending}
        className="rounded-md border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950"
      >
        삭제
      </button>
    </>
  );
}
