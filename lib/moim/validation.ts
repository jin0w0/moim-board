/**
 * Input validation rules shared by the server (application module) and the
 * client forms. Pure: no server-only imports, no clock reads; callers pass
 * "today" in (see `kstToday` in time.ts).
 */
import { SLOT_MINUTES } from "./slots";
import { DAY_MINUTES } from "./time";

export const TITLE_MAX = 50;
export const CANDIDATE_DATES_MAX = 7;

export type FieldErrors<F extends string> = Partial<Record<F, string>>;

export type Validated<T, F extends string> =
  | { ok: true; value: T }
  | { ok: false; errors: FieldErrors<F> };

export type CreateRoomInput = {
  title: string;
  candidateDates: string[];
  startMinute: number;
  endMinute: number;
};

export type CreateRoomField = "title" | "candidateDates" | "timeRange";

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function isSlotBoundary(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= DAY_MINUTES &&
    value % SLOT_MINUTES === 0
  );
}

/**
 * Validates an untrusted room title (creating or renaming a room): trimmed,
 * then 1 to TITLE_MAX characters.
 */
export function validateTitle(input: unknown): Validated<string, "title"> {
  const title = typeof input === "string" ? input.trim() : "";
  const length = [...title].length;
  if (length === 0) return { ok: false, errors: { title: "제목을 입력해 주세요." } };
  if (length > TITLE_MAX)
    return { ok: false, errors: { title: `제목은 ${TITLE_MAX}자 이하로 입력해 주세요.` } };
  return { ok: true, value: title };
}

const PAST_DATE = "오늘 이전 날짜는 고를 수 없습니다.";

/**
 * The per-date rule for picking a Candidate Date (creating a room or adding
 * one): a real "YYYY-MM-DD" date, `today` (KST) or later.
 */
function candidateDateProblem(input: unknown, today: string): "not_a_date" | "past" | null {
  if (!isCalendarDate(input)) return "not_a_date";
  if (input < today) return "past";
  return null;
}

/** Validates one untrusted Candidate Date to add to a room (see `candidateDateProblem`). */
export function validateCandidateDate(
  input: unknown,
  today: string,
): Validated<string, "date"> {
  const problem = candidateDateProblem(input, today);
  if (problem === "not_a_date") return { ok: false, errors: { date: "날짜를 골라 주세요." } };
  if (problem === "past") return { ok: false, errors: { date: PAST_DATE } };
  return { ok: true, value: input as string };
}

/**
 * Validates one untrusted Candidate Date to remove from a room: a real
 * "YYYY-MM-DD" date. Past dates are fine (they can be removed).
 */
export function validateCandidateDateToRemove(input: unknown): Validated<string, "date"> {
  if (!isCalendarDate(input)) return { ok: false, errors: { date: "올바르지 않은 날짜입니다." } };
  return { ok: true, value: input };
}

/**
 * Validates untrusted "create room" input. The title is trimmed; candidate
 * dates come back sorted ascending.
 */
export function validateCreateRoom(
  input: unknown,
  today: string,
): Validated<CreateRoomInput, CreateRoomField> {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<
    string,
    unknown
  >;
  const errors: FieldErrors<CreateRoomField> = {};

  const titleCheck = validateTitle(raw.title);
  const title = titleCheck.ok ? titleCheck.value : "";
  if (!titleCheck.ok) errors.title = titleCheck.errors.title;

  const dates: unknown[] = Array.isArray(raw.candidateDates) ? raw.candidateDates : [];
  if (dates.length === 0) errors.candidateDates = "후보 날짜를 1개 이상 골라 주세요.";
  else if (dates.length > CANDIDATE_DATES_MAX)
    errors.candidateDates = `후보 날짜는 최대 ${CANDIDATE_DATES_MAX}개까지 고를 수 있습니다.`;
  else {
    const problems = dates.map((d) => candidateDateProblem(d, today));
    if (problems.includes("not_a_date")) errors.candidateDates = "올바르지 않은 날짜가 있습니다.";
    else if (new Set(dates).size !== dates.length)
      errors.candidateDates = "같은 날짜를 두 번 고를 수 없습니다.";
    else if (problems.includes("past")) errors.candidateDates = PAST_DATE;
  }

  const { startMinute, endMinute } = raw;
  if (!isSlotBoundary(startMinute) || !isSlotBoundary(endMinute))
    errors.timeRange = "시간은 00:00~24:00 사이에서 30분 단위로 골라 주세요.";
  else if (startMinute >= endMinute)
    errors.timeRange = "시작 시각은 종료 시각보다 앞서야 합니다.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      candidateDates: [...(dates as string[])].sort(),
      startMinute: startMinute as number,
      endMinute: endMinute as number,
    },
  };
}

export const NICKNAME_MAX = 12;
export const PIN_LENGTH = 4;
const PIN_PATTERN = /^[0-9]{4}$/;

export type EntryInput = { nickname: string; pin: string };

export type EntryField = "nickname" | "pin";

/**
 * Validates untrusted entry input. The nickname is trimmed (case is kept:
 * "Minsu" and "minsu" are different Participants); the PIN must be exactly
 * four ASCII digits.
 */
export function validateEntry(input: unknown): Validated<EntryInput, EntryField> {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<
    string,
    unknown
  >;
  const errors: FieldErrors<EntryField> = {};

  const nickname = typeof raw.nickname === "string" ? raw.nickname.trim() : "";
  const nicknameLength = [...nickname].length;
  if (nicknameLength === 0) errors.nickname = "닉네임을 입력해 주세요.";
  else if (nicknameLength > NICKNAME_MAX)
    errors.nickname = `닉네임은 ${NICKNAME_MAX}자 이하로 입력해 주세요.`;

  const pin = typeof raw.pin === "string" ? raw.pin : "";
  if (!PIN_PATTERN.test(pin)) errors.pin = `PIN은 숫자 ${PIN_LENGTH}자리로 입력해 주세요.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { nickname, pin } };
}

export const TASK_CONTENT_MAX = 100;

export type CreateTaskInput = {
  content: string;
  assigneeId: string;
  /** "YYYY-MM-DD" (KST), or `null` for no due date. Past dates are allowed. */
  dueDate: string | null;
};

export type CreateTaskField = "content" | "assigneeId" | "dueDate";

/**
 * Validates untrusted "create task" input. The content is trimmed; an empty
 * or missing due date means none. Whether the Assignee is a Participant of
 * the room is checked by the application module, not here.
 */
export function validateCreateTask(
  input: unknown,
): Validated<CreateTaskInput, CreateTaskField> {
  const raw = (typeof input === "object" && input !== null ? input : {}) as Record<
    string,
    unknown
  >;
  const errors: FieldErrors<CreateTaskField> = {};

  const content = typeof raw.content === "string" ? raw.content.trim() : "";
  const contentLength = [...content].length;
  if (contentLength === 0) errors.content = "할 일 내용을 입력해 주세요.";
  else if (contentLength > TASK_CONTENT_MAX)
    errors.content = `할 일 내용은 ${TASK_CONTENT_MAX}자 이하로 입력해 주세요.`;

  const assigneeId = typeof raw.assigneeId === "string" ? raw.assigneeId : "";
  if (assigneeId === "") errors.assigneeId = "담당자를 골라 주세요.";

  const rawDue = raw.dueDate;
  let dueDate: string | null = null;
  if (rawDue !== undefined && rawDue !== null && rawDue !== "") {
    if (isCalendarDate(rawDue)) dueDate = rawDue;
    else errors.dueDate = "마감일은 올바른 날짜로 입력해 주세요.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { content, assigneeId, dueDate } };
}
