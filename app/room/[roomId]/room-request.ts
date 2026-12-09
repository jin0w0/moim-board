import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { CANDIDATE_DATES_MAX } from "@/lib/moim/validation";

/**
 * Shared plumbing for the room page's change requests (title, candidate
 * dates, participants): send the request, turn an error body
 * (`{ error: <status>, ...details }`, see lib/server/http.ts) into a Korean
 * message, then reload the room view either way.
 */

export const TOO_MANY_DATES_MESSAGE = `후보 날짜는 최대 ${CANDIDATE_DATES_MAX}개까지 둘 수 있습니다.`;
export const LAST_DATE_MESSAGE =
  "후보 날짜는 1개 이상 있어야 해서 마지막 날짜는 삭제할 수 없습니다.";

type ErrorBody = { error?: unknown; errors?: unknown; taskCount?: unknown };

/** `null` = show nothing; `undefined` = use the caller's fallback. */
type MessageFor = (body: ErrorBody) => string | null | undefined;

const MESSAGES: Record<string, MessageFor> = {
  invalid: ({ errors }) =>
    typeof errors === "object" && errors !== null
      ? Object.values(errors).find((v): v is string => typeof v === "string")
      : undefined,
  viewer: () => "입장한 참여자만 방을 수정할 수 있습니다.",
  too_many_dates: () => TOO_MANY_DATES_MESSAGE,
  last_date: () => LAST_DATE_MESSAGE,
  has_tasks: ({ taskCount }) =>
    typeof taskCount === "number" && taskCount > 0
      ? `담당 할 일 ${taskCount}개를 먼저 삭제하세요.`
      : "담당 할 일을 먼저 삭제하세요.",
  // Already removed elsewhere: the reload shows the current list (story 31).
  participant_not_found: () => null,
};

export type MessageOverrides = Partial<Record<string, string | null>>;

/**
 * The message for a failed request's body, or `null` when nothing should be
 * shown. `failed` covers unknown statuses and unreadable bodies; `overrides`
 * replaces the shared message of a status for one caller.
 */
export function requestErrorMessage(
  body: unknown,
  failed: string,
  overrides: MessageOverrides = {},
): string | null {
  const data: ErrorBody = typeof body === "object" && body !== null ? body : {};
  const status = typeof data.error === "string" ? data.error : "";
  if (status in overrides) return overrides[status] ?? null;
  const message = MESSAGES[status]?.(data);
  return message === undefined ? failed : message;
}

export type RoomRequestResult = { ok: true } | { ok: false; message: string | null };

/**
 * Returns `send(method, url, body?, { failed, overrides? })`: sends JSON
 * (when `body` is given), maps an error response with `requestErrorMessage`,
 * and refreshes the room view after any response. A network failure gives
 * `failed` without a refresh.
 */
export function useRoomRequest() {
  const router = useRouter();
  return useCallback(
    async (
      method: "PATCH" | "POST" | "DELETE",
      url: string,
      body: unknown,
      messages: { failed: string; overrides?: MessageOverrides },
    ): Promise<RoomRequestResult> => {
      try {
        const response = await fetch(url, {
          method,
          ...(body === undefined
            ? {}
            : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
        });
        let result: RoomRequestResult = { ok: true };
        if (!response.ok) {
          const data = await response.json().catch(() => null);
          result = {
            ok: false,
            message: requestErrorMessage(data, messages.failed, messages.overrides),
          };
        }
        router.refresh();
        return result;
      } catch {
        return { ok: false, message: messages.failed };
      }
    },
    [router],
  );
}
