import type { ReactNode } from "react";
import type { Task } from "@/lib/moim";
import { formatCandidateDate, TASK_STATUS_LABEL } from "@/lib/moim/format";

const STATUS_CLASS: Record<Task["status"], string> = {
  todo: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  doing: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  done: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
};

/**
 * One row of the task board: content, Assignee, due date and TaskStatus.
 * Overdue (past due and not done) rows are highlighted. `children` is the
 * slot for row actions (status change / delete, ticket 09).
 */
export function TaskListItem({ task, children }: { task: Task; children?: ReactNode }) {
  return (
    <li
      className={`flex flex-col gap-2 rounded-md border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
        task.overdue
          ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40"
          : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className={`break-all ${task.status === "done" ? "text-zinc-500 line-through" : ""}`}>
          {task.content}
        </p>
        <p className="flex flex-wrap gap-x-3 text-sm text-zinc-600 dark:text-zinc-400">
          <span>
            담당 <strong className="font-medium break-all">{task.assignee.nickname}</strong>
          </span>
          <span className={task.overdue ? "font-semibold text-red-600 dark:text-red-400" : ""}>
            {task.dueDate ? `마감 ${formatCandidateDate(task.dueDate)}` : "마감일 없음"}
            {task.overdue && " · 기한 지남"}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_CLASS[task.status]}`}>
          {TASK_STATUS_LABEL[task.status]}
        </span>
        {children}
      </div>
    </li>
  );
}
