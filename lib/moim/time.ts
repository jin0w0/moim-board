/**
 * Time conventions shared by server and client. Pure: no clock reads;
 * callers pass the instant in. Dates are "YYYY-MM-DD" in KST; times of day
 * are minutes since midnight KST.
 */

export const DAY_MINUTES = 24 * 60;

/** KST is UTC+9 all year (no daylight saving). */
export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** The KST calendar date ("YYYY-MM-DD") of an instant. */
export function kstToday(now: Date): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}
