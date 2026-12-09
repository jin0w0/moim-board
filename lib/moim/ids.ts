/** Participant and Task IDs are UUIDs (`randomUUID()`). */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether `value` has the shape of a Participant or Task ID, so it is safe to query by. */
export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}
