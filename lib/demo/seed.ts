/**
 * Demo room seed (spec "데모 시드"). Builds a filled room through the
 * MoimBoard's public functions only, so the data passes the real validation
 * and PIN hashing. `scripts/seed-demo.ts` runs it against the production DB.
 */
import { randomInt } from "node:crypto";
import type { Clock, MoimBoard, Slot, TaskStatus } from "@/lib/moim";
import { kstToday, PIN_LENGTH, SLOT_MINUTES } from "@/lib/moim/validation";

const DAYS = 5;
const START_MINUTE = 10 * 60;
const END_MINUTE = 22 * 60;

/** [day offset from today, start hour, end hour (exclusive)]; half hours allowed. */
type Range = [day: number, from: number, to: number];

/**
 * Overlaps are chosen so the Top 3 is meaningful: all five on day 1
 * 19:00–20:30, four on day 3 11:00–12:00, and smaller groups elsewhere.
 */
const PARTICIPANTS: { nickname: string; ranges: Range[] }[] = [
  { nickname: "민수", ranges: [[0, 14, 18], [1, 18, 22], [3, 10, 13]] },
  { nickname: "지은", ranges: [[1, 17, 21], [3, 10, 12], [4, 13, 17]] },
  { nickname: "현우", ranges: [[0, 15, 19], [1, 19, 22], [3, 11, 14]] },
  { nickname: "서연", ranges: [[1, 19, 21], [2, 10, 15], [3, 10, 12], [4, 14, 16]] },
  { nickname: "도윤", ranges: [[1, 18, 20.5], [2, 13, 17], [4, 15, 18]] },
];

/** Due day offsets are relative to today; a negative one makes the Task overdue. */
const TASKS: { content: string; assignee: string; dueDay: number | null; status: TaskStatus }[] =
  [
    { content: "발표 자료 초안 만들기", assignee: "지은", dueDay: 3, status: "doing" },
    { content: "회의실 예약하기", assignee: "현우", dueDay: 1, status: "done" },
    { content: "역할 분담표 정리하기", assignee: "서연", dueDay: -1, status: "todo" },
    { content: "참고 자료 조사해서 공유하기", assignee: "도윤", dueDay: 4, status: "todo" },
    { content: "첫 회의 안건 정리하기", assignee: "민수", dueDay: null, status: "doing" },
  ];

export type SeededDemoRoom = {
  roomId: string;
  /** URL path of the room page. */
  path: string;
  /** Demo Participants with their random PINs (print only, never store). */
  participants: { nickname: string; pin: string }[];
};

/** Creates a new demo room on every call, with dates starting today (KST) per `clock`. */
export async function seedDemoRoom(board: MoimBoard, clock: Clock): Promise<SeededDemoRoom> {
  const today = kstToday(clock());
  const dayAt = (offset: number) => addDays(today, offset);

  const created = await board.createRoom({
    title: "[데모] 캡스톤 프로젝트 회의",
    candidateDates: Array.from({ length: DAYS }, (_, i) => dayAt(i)),
    startMinute: START_MINUTE,
    endMinute: END_MINUTE,
  });
  if (!created.ok) throw new Error(`createRoom failed: ${JSON.stringify(created.errors)}`);
  const { roomId } = created;

  const members = new Map<string, { id: string; token: string; pin: string }>();
  for (const { nickname, ranges } of PARTICIPANTS) {
    const pin = randomPin();
    const entry = await board.enter(roomId, { nickname, pin });
    if (!entry.ok) throw new Error(`enter ${nickname} failed: ${JSON.stringify(entry)}`);
    members.set(nickname, { id: entry.participant.id, token: entry.sessionToken, pin });

    const slots = ranges.flatMap(([day, from, to]) => slotsBetween(dayAt(day), from, to));
    const saved = await board.saveAvailability(roomId, entry.sessionToken, slots);
    if (!saved.ok) throw new Error(`saveAvailability ${nickname} failed: ${saved.status}`);
  }

  const [, organizer] = [...members.entries()][0];
  for (const task of TASKS) {
    const assignee = members.get(task.assignee);
    if (!assignee) throw new Error(`unknown assignee ${task.assignee}`);
    const created = await board.createTask(roomId, organizer.token, {
      content: task.content,
      assigneeId: assignee.id,
      ...(task.dueDay === null ? {} : { dueDate: dayAt(task.dueDay) }),
    });
    if (!created.ok) throw new Error(`createTask failed: ${JSON.stringify(created)}`);
    if (task.status !== "todo") {
      const updated = await board.setTaskStatus(
        roomId,
        assignee.token,
        created.task.id,
        task.status,
      );
      if (!updated.ok) throw new Error(`setTaskStatus failed: ${JSON.stringify(updated)}`);
    }
  }

  return {
    roomId,
    path: `/room/${roomId}`,
    participants: [...members].map(([nickname, { pin }]) => ({ nickname, pin })),
  };
}

function randomPin(): string {
  return String(randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, "0");
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function slotsBetween(date: string, fromHour: number, toHour: number): Slot[] {
  const slots: Slot[] = [];
  for (let m = fromHour * 60; m < toHour * 60; m += SLOT_MINUTES) {
    slots.push({ date, startMinute: m });
  }
  return slots;
}
