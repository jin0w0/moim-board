/** TaskStatus values: todo (진행 전) / doing (진행 중) / done (완료). */
export const TASK_STATUSES = ["todo", "doing", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export function isTaskStatus(value: unknown): value is TaskStatus {
  return (TASK_STATUSES as readonly unknown[]).includes(value);
}

/** The status button's cycle: todo → doing → done → todo. Computed by the screen. */
export function nextTaskStatus(status: TaskStatus): TaskStatus {
  return TASK_STATUSES[(TASK_STATUSES.indexOf(status) + 1) % TASK_STATUSES.length];
}
