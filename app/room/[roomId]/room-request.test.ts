import { describe, expect, it } from "vitest";
import { requestErrorMessage } from "./room-request";

const FAILED = "요청을 처리하지 못했습니다. 다시 시도해 주세요.";

describe("requestErrorMessage", () => {
  it("shows nothing when the participant was already removed elsewhere (the list just reloads)", () => {
    expect(requestErrorMessage({ error: "participant_not_found" }, FAILED)).toBeNull();
  });

  it("names the number of Tasks still assigned", () => {
    expect(requestErrorMessage({ error: "has_tasks", taskCount: 2 }, FAILED)).toBe(
      "담당 할 일 2개를 먼저 삭제하세요.",
    );
  });

  it("asks to delete the assigned Tasks without a count when the count is 0 or missing", () => {
    expect(requestErrorMessage({ error: "has_tasks", taskCount: 0 }, FAILED)).toBe(
      "담당 할 일을 먼저 삭제하세요.",
    );
    expect(requestErrorMessage({ error: "has_tasks" }, FAILED)).toBe(
      "담당 할 일을 먼저 삭제하세요.",
    );
  });

  it("shows the field error of an invalid request, else the caller's fallback", () => {
    expect(
      requestErrorMessage({ error: "invalid", errors: { title: "제목을 입력해 주세요." } }, FAILED),
    ).toBe("제목을 입력해 주세요.");
    expect(requestErrorMessage({ error: "invalid" }, FAILED)).toBe(FAILED);
  });

  it("lets a caller override a status's message, and falls back for unknown statuses", () => {
    expect(
      requestErrorMessage({ error: "viewer" }, FAILED, { viewer: "다른 문구" }),
    ).toBe("다른 문구");
    expect(requestErrorMessage({ error: "viewer" }, FAILED)).toBe(
      "입장한 참여자만 방을 수정할 수 있습니다.",
    );
    expect(requestErrorMessage({ error: "room_not_found" }, FAILED)).toBe(FAILED);
    expect(requestErrorMessage(null, FAILED)).toBe(FAILED);
  });
});
