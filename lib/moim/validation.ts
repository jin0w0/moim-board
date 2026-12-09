/**
 * Input validation rules shared by the server (application module) and the
 * client forms. Pure: no server-only imports, no clock reads; callers pass
 * "today" in (see `kstToday`).
 */

export const TITLE_MAX = 50;
export const CANDIDATE_DATES_MAX = 7;
export const SLOT_MINUTES = 30;
export const DAY_MINUTES = 24 * 60;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** The KST calendar date ("YYYY-MM-DD") of an instant. */
export function kstToday(now: Date): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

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

  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const titleLength = [...title].length;
  if (titleLength === 0) errors.title = "제목을 입력해 주세요.";
  else if (titleLength > TITLE_MAX)
    errors.title = `제목은 ${TITLE_MAX}자 이하로 입력해 주세요.`;

  const dates: unknown[] = Array.isArray(raw.candidateDates) ? raw.candidateDates : [];
  if (dates.length === 0) errors.candidateDates = "후보 날짜를 1개 이상 골라 주세요.";
  else if (dates.length > CANDIDATE_DATES_MAX)
    errors.candidateDates = `후보 날짜는 최대 ${CANDIDATE_DATES_MAX}개까지 고를 수 있습니다.`;
  else if (!dates.every(isCalendarDate))
    errors.candidateDates = "올바르지 않은 날짜가 있습니다.";
  else if (new Set(dates).size !== dates.length)
    errors.candidateDates = "같은 날짜를 두 번 고를 수 없습니다.";
  else if (dates.some((d) => d < today))
    errors.candidateDates = "오늘 이전 날짜는 고를 수 없습니다.";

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
/** Consecutive wrong PINs (per Participant) that lock entry (ADR 0001). */
export const MAX_FAILED_ATTEMPTS = 5;
/** How long an entry lock lasts (ADR 0001). */
export const LOCK_MINUTES = 5;
/** Most Participants a Room can have; existing ones can always re-enter. */
export const MAX_PARTICIPANTS = 30;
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
