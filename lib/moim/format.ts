/**
 * Display helpers shared by server and client components. Pure, no
 * server-only imports.
 */

import type { TaskStatus } from "./validation";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** "HH:MM" for minutes since midnight (1440 renders as "24:00"). */
export function formatMinute(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "3월 3일 (화)" for "2026-03-03". */
export function formatCandidateDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAYS[d.getUTCDay()]})`;
}

/** Display label for each TaskStatus. */
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "진행 전",
  doing: "진행 중",
  done: "완료",
};
