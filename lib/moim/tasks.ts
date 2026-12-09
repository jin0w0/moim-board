import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { participants, tasks } from "@/lib/db/schema";
import type { Deps } from "./context";
import { checkSession, UUID_PATTERN, type Participant } from "./participants";
import { roomExists } from "./rooms";
import {
  kstToday,
  validateCreateTask,
  type CreateTaskField,
  type FieldErrors,
  type TaskStatus,
} from "./validation";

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
 * The Assignee must be a Participant of the same room.
 */
export async function createTask(
  deps: Deps,
  roomId: string,
  sessionToken: string | undefined,
  input: unknown,
): Promise<CreateTaskResult> {
  const validated = validateCreateTask(input);
  if (!validated.ok) return { ok: false, status: "invalid", errors: validated.errors };
  if (!(await roomExists(deps, roomId))) return { ok: false, status: "room_not_found" };
  const me = await checkSession(deps, roomId, sessionToken);
  if (!me) return { ok: false, status: "viewer" };

  const { content, assigneeId, dueDate } = validated.value;
  const [assignee] = UUID_PATTERN.test(assigneeId)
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
  return {
    ok: true,
    task: {
      id: row.id,
      content: row.content,
      assignee,
      dueDate: row.dueDate,
      status: row.status,
      overdue: isOverdue(row.dueDate, row.status, kstToday(now)),
    },
  };
}

/** All Tasks of a room in creation order (oldest first), with overdue flags. */
export async function listTasks(deps: Deps, roomId: string): Promise<Task[]> {
  const today = kstToday(deps.clock());
  const rows = await deps.db
    .select({
      id: tasks.id,
      content: tasks.content,
      assigneeId: participants.id,
      assigneeNickname: participants.nickname,
      dueDate: tasks.dueDate,
      status: tasks.status,
    })
    .from(tasks)
    .innerJoin(participants, eq(tasks.assigneeId, participants.id))
    .where(eq(tasks.roomId, roomId))
    .orderBy(asc(tasks.createdAt), asc(tasks.id));
  return rows.map((r) => ({
    id: r.id,
    content: r.content,
    assignee: { id: r.assigneeId, nickname: r.assigneeNickname },
    dueDate: r.dueDate,
    status: r.status,
    overdue: isOverdue(r.dueDate, r.status, today),
  }));
}
