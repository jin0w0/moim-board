"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Participant, Task } from "@/lib/moim";
import { TaskActions } from "./task-actions";
import { TaskForm } from "./task-form";
import { TaskListItem } from "./task-list-item";

/**
 * The task board at the bottom of the room page. Everyone (Participants and
 * Viewers) sees the Task list; only a Participant sees the create form and
 * the per-row status / delete buttons.
 * The room view is reloaded when the window regains focus.
 */
export function TaskBoard({
  roomId,
  tasks,
  participants,
  me,
}: {
  roomId: string;
  tasks: Task[];
  participants: Participant[];
  me: Participant | null;
}) {
  const router = useRouter();
  useEffect(() => {
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [router]);

  return (
    <section className="flex flex-col gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">역할 분담 · 할 일 {tasks.length}개</h2>
      {tasks.length === 0 ? (
        <p className="text-sm text-zinc-500">아직 등록된 할 일이 없습니다.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tasks.map((task) => (
            <TaskListItem key={task.id} task={task}>
              {me && <TaskActions roomId={roomId} task={task} />}
            </TaskListItem>
          ))}
        </ul>
      )}
      {me ? (
        <TaskForm key={me.id} roomId={roomId} participants={participants} me={me} />
      ) : (
        <p className="text-sm text-zinc-500">할 일을 등록하려면 먼저 입장해 주세요.</p>
      )}
    </section>
  );
}
