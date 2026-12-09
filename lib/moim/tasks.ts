import { randomUUID } from "node:crypto";
import { and, asc, eq, type SQL } from "drizzle-orm";
import { participants, tasks } from "@/lib/db/schema";
import type { Deps } from "./context";
import { isUuid } from "./ids";
import { checkSession, type Participant } from "./participants";
import { findRoom } from "./rooms";
import {
  validateCreateTask,
  type CreateTaskField,
  type FieldErrors,
} from "./validation";
import { isTaskStatus, type TaskStatus } from "./task-status";
import { kstToday } from "./time";

/** A Task as the room view shows it. */
export type Task = {
  id: string;
  content: string;
  assignee: Participant;
  /** "YYYY-MM-DD" (KST) or `null`. */
  dueDate: string | null;
  status: TaskStatus;
  /** Due date is before today (KST, injected clock) and the Task is not done. */
  overdue: boolean;
};

export type CreateTaskResult =
  | { ok: true; task: Task }
  | { ok: false; status: "invalid"; errors: FieldErrors<CreateTaskField> }
  | { ok: false; status: "room_not_found" }
  /** The caller is a Viewer: only Participants can create Tasks. */
  | { ok: false; status: "viewer" };

function isOverdue(dueDate: string | null, status: TaskStatus, today: string): boolean {
  return dueDate !== null && dueDate < today && status !== "done";
}

/**
 * Create a Task (status todo) in this room for the session's Participant.
 * The Assignee must be a Participant of the same room. Checks run room →
 * session → input, so a Viewer is always told `viewer`.
 */
export async function createTask(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  input: unknown,
): Promise<CreateTaskResult> {
  const denied = await denyTaskChange(deps, roomId, sessionToken);
  if (denied) return denied;
  const validated = validateCreateTask(input);
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };

  const { content, assigneeId, dueDate } = validated.value;
  const [assignee] = isUuid(assigneeId)
    ? await deps.db
        .select({ id: participants.id, nickname: participants.nickname })
        .from(participants)
        .where(and(eq(participants.id, assigneeId), eq(participants.roomId, roomId)))
    : [];
  if (!assignee) {
    return {
      ok: false,
      status: "invalid",
      errors: { assigneeId: "이 방의 참여자 중에서 담당자를 골라 주세요." },
    };
  }

  const now = deps.clock();
  const [row] = await deps.db
    .insert(tasks)
    .values({
      id: randomUUID(),
      roomId,
      content,
      assigneeId: assignee.id,
      dueDate,
      status: "todo",
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return { ok: true, task: toTask({ ...row, assignee }, kstToday(now)) };
}

/** All Tasks of a room in creation order (oldest first), with overdue flags. */
export async function listTasks(deps: Deps, roomId: string): Promise<Task[]> {
  return selectTasks(deps, eq(tasks.roomId, roomId));
}

/** Tasks matching `where`, oldest first, as the room view shows them. */
async function selectTasks(deps: Deps, where: SQL | undefined): Promise<Task[]> {
  const today = kstToday(deps.clock());
  const rows = await deps.db
    .select({
      id: tasks.id,
      content: tasks.content,
      assignee: { id: participants.id, nickname: participants.nickname },
      dueDate: tasks.dueDate,
      status: tasks.status,
    })
    .from(tasks)
    .innerJoin(participants, eq(tasks.assigneeId, participants.id))
    .where(where)
    .orderBy(asc(tasks.createdAt), asc(tasks.id));
  return rows.map((row) => toTask(row, today));
}

/** A stored Task with its Assignee, as the room view shows it on `today` (KST). */
function toTask(row: Omit<Task, "overdue">, today: string): Task {
  return {
    id: row.id,
    content: row.content,
    assignee: { id: row.assignee.id, nickname: row.assignee.nickname },
    dueDate: row.dueDate,
    status: row.status,
    overdue: isOverdue(row.dueDate, row.status, today),
  };
}

export type SetTaskStatusResult =
  | { ok: true; task: Task }
  /** The Task does not exist (e.g. already deleted) or belongs to another room. */
  | { ok: false; status: "task_not_found" }
  /** The target value is not a TaskStatus. */
  | { ok: false; status: "invalid" }
  | { ok: false; status: "room_not_found" }
  /** The caller is a Viewer: only Participants can change Tasks. */
  | { ok: false; status: "viewer" };

/** Condition matching the Task only if it exists in this room. */
function taskInRoom(roomId: string, taskId: string) {
  return and(eq(tasks.id, taskId), eq(tasks.roomId, roomId));
}

/**
 * Room and Participant checks shared by the Task use cases, run before any
 * input or target check; `null` means allowed.
 */
async function denyTaskChange(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
): Promise<{ ok: false; status: "room_not_found" | "viewer" } | null> {
  if (!(await findRoom(deps, roomId))) return { ok: false, status: "room_not_found" };
  if (!(await checkSession(deps, roomId, sessionToken))) return { ok: false, status: "viewer" };
  return null;
}

/**
 * Write the target TaskStatus as-is (the screen computes the next status in
 * the cycle), so concurrent writers end with the last value written.
 */
export async function setTaskStatus(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  taskId: string,
  status: unknown,
): Promise<SetTaskStatusResult> {
  const denied = await denyTaskChange(deps, roomId, sessionToken);
  if (denied) return denied;
  if (!isTaskStatus(status)) return { ok: false, status: "invalid" };
  if (!isUuid(taskId)) return { ok: false, status: "task_not_found" };
  const [updated] = await deps.db
    .update(tasks)
    .set({ status, updatedAt: deps.clock() })
    .where(taskInRoom(roomId, taskId))
    .returning({ id: tasks.id });
  if (!updated) return { ok: false, status: "task_not_found" };
  const [task] = await selectTasks(deps, taskInRoom(roomId, taskId));
  return { ok: true, task };
}

export type DeleteTaskResult =
  | { ok: true }
  | { ok: false; status: "task_not_found" | "room_not_found" | "viewer" };

/** Delete a Task of this room. Any Participant may delete any Task. */
export async function deleteTask(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  taskId: string,
): Promise<DeleteTaskResult> {
  const denied = await denyTaskChange(deps, roomId, sessionToken);
  if (denied) return denied;
  if (!isUuid(taskId)) return { ok: false, status: "task_not_found" };
  const [deleted] = await deps.db
    .delete(tasks)
    .where(taskInRoom(roomId, taskId))
    .returning({ id: tasks.id });
  if (!deleted) return { ok: false, status: "task_not_found" };
  return { ok: true };
}
