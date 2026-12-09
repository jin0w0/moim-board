import "server-only";

/**
 * HTTP mapping shared by every route handler, so one use-case outcome always
 * becomes the same status code and body: `{ error: <status>, ...details }`.
 */

/** HTTP status for each use-case failure status. */
const FAILURE_HTTP_STATUS = {
  invalid: 400,
  wrong_pin: 401,
  viewer: 403,
  room_not_found: 404,
  task_not_found: 404,
  participant_not_found: 404,
  room_full: 409,
  has_tasks: 409,
  too_many_dates: 409,
  last_date: 409,
  locked: 429,
} as const;

/**
 * A failed use-case result. Extra fields (`errors`, `remainingAttempts`,
 * `lockedUntil`, ...) go into the body; `retryAfterSeconds` becomes the
 * Retry-After header instead.
 */
export type UseCaseFailure = {
  ok: false;
  status: keyof typeof FAILURE_HTTP_STATUS;
  retryAfterSeconds?: number;
};

export function failureResponse(result: UseCaseFailure): Response {
  const { status, retryAfterSeconds, ...rest } = result;
  const details: Record<string, unknown> = { ...rest };
  delete details.ok;
  const headers: HeadersInit =
    retryAfterSeconds === undefined ? {} : { "Retry-After": String(retryAfterSeconds) };
  return Response.json(
    { error: status, ...details },
    { status: FAILURE_HTTP_STATUS[status], headers },
  );
}

/** Reads the request body as JSON; a malformed body yields 400 `{ error: "invalid_json" }`. */
export async function readJsonBody(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return {
      ok: false,
      response: Response.json({ error: "invalid_json" }, { status: 400 }),
    };
  }
}

/** A named field of a JSON object body, or `undefined`. */
export function bodyField(body: unknown, name: string): unknown {
  return typeof body === "object" && body !== null
    ? (body as Record<string, unknown>)[name]
    : undefined;
}
