import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";

let t: Awaited<ReturnType<typeof makeBoard>>;
let roomId: string;

async function newRoom() {
  const result = await t.board.createRoom({
    title: "캡스톤 회의",
    candidateDates: ["2026-03-03"],
    startMinute: 9 * 60,
    endMinute: 18 * 60,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.roomId;
}

/** Enters and returns { participant, sessionToken }, failing the test otherwise. */
async function enterOk(nickname: string, pin = "1234", room = roomId) {
  const result = await t.board.enter(room, { nickname, pin });
  if (!result.ok) throw new Error(`entry failed: ${JSON.stringify(result)}`);
  return result;
}

beforeEach(async () => {
  t = await makeBoard();
  roomId = await newRoom();
});
afterEach(async () => {
  await t.close();
});

describe("createTask", () => {
  it("adds a todo task that the room view lists with its assignee", async () => {
    const minsu = await enterOk("민수");
    const result = await t.board.createTask(roomId, minsu.sessionToken, {
      content: "발표 자료 만들기",
      assigneeId: minsu.participant.id,
      dueDate: "2026-03-05",
    });
    expect(result).toEqual({ ok: true, task: expect.objectContaining({ status: "todo" }) });

    const view = await t.board.getRoomView(roomId);
    expect(view?.tasks).toEqual([
      {
        id: expect.any(String),
        content: "발표 자료 만들기",
        assignee: minsu.participant,
        dueDate: "2026-03-05",
        status: "todo",
        overdue: false,
      },
    ]);
  });

  it("lists tasks in creation order, oldest first, with any participant as assignee", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    for (const [content, assignee] of [
      ["첫째", jiyoung],
      ["둘째", minsu],
      ["셋째", jiyoung],
    ] as const) {
      const r = await t.board.createTask(roomId, minsu.sessionToken, {
        content,
        assigneeId: assignee.participant.id,
      });
      expect(r.ok).toBe(true);
      t.clock.advance(1000);
    }

    const view = await t.board.getRoomView(roomId, jiyoung.sessionToken);
    expect(view?.tasks.map((task) => [task.content, task.assignee.nickname])).toEqual([
      ["첫째", "지영"],
      ["둘째", "민수"],
      ["셋째", "지영"],
    ]);
  });

  it("trims the content and treats a missing or empty due date as none", async () => {
    const minsu = await enterOk("민수");
    await t.board.createTask(roomId, minsu.sessionToken, {
      content: "  회의록 정리  ",
      assigneeId: minsu.participant.id,
      dueDate: "",
    });
    const view = await t.board.getRoomView(roomId);
    expect(view?.tasks).toMatchObject([{ content: "회의록 정리", dueDate: null }]);
  });

  it("accepts content of exactly 100 characters and rejects empty or 101", async () => {
    const minsu = await enterOk("민수");
    const create = (content: string) =>
      t.board.createTask(roomId, minsu.sessionToken, {
        content,
        assigneeId: minsu.participant.id,
      });

    expect(await create("가".repeat(100))).toMatchObject({ ok: true });
    expect(await create("가".repeat(101))).toEqual({
      ok: false,
      status: "invalid",
      errors: { content: expect.any(String) },
    });
    expect(await create("   ")).toEqual({
      ok: false,
      status: "invalid",
      errors: { content: expect.any(String) },
    });
    const view = await t.board.getRoomView(roomId);
    expect(view?.tasks).toHaveLength(1);
  });

  it("rejects a malformed or impossible due date but allows a past one", async () => {
    const minsu = await enterOk("민수");
    const create = (dueDate: unknown) =>
      t.board.createTask(roomId, minsu.sessionToken, {
        content: "자료 조사",
        assigneeId: minsu.participant.id,
        dueDate,
      });

    for (const bad of ["2026/03/05", "2026-02-30", "내일", 20260305]) {
      expect(await create(bad)).toEqual({
        ok: false,
        status: "invalid",
        errors: { dueDate: expect.any(String) },
      });
    }
    expect(await create("2026-01-15")).toMatchObject({ ok: true });
  });

  it("requires an assignee", async () => {
    const minsu = await enterOk("민수");
    const result = await t.board.createTask(roomId, minsu.sessionToken, { content: "자료 조사" });
    expect(result).toEqual({
      ok: false,
      status: "invalid",
      errors: { assigneeId: expect.any(String) },
    });
  });

  it("rejects a participant of another room as assignee", async () => {
    const minsu = await enterOk("민수");
    const otherRoom = await newRoom();
    const stranger = await enterOk("외부인", "1234", otherRoom);

    const result = await t.board.createTask(roomId, minsu.sessionToken, {
      content: "자료 조사",
      assigneeId: stranger.participant.id,
    });
    expect(result).toEqual({
      ok: false,
      status: "invalid",
      errors: { assigneeId: expect.any(String) },
    });
    expect((await t.board.getRoomView(roomId))?.tasks).toEqual([]);
  });

  it("rejects an assignee ID that is not a participant at all", async () => {
    const minsu = await enterOk("민수");
    for (const assigneeId of ["not-a-uuid", "00000000-0000-4000-8000-000000000000"]) {
      expect(
        await t.board.createTask(roomId, minsu.sessionToken, { content: "x", assigneeId }),
      ).toMatchObject({ ok: false, status: "invalid", errors: { assigneeId: expect.any(String) } });
    }
  });

  it("rejects a Viewer (no token, forged token, or another room's session)", async () => {
    const minsu = await enterOk("민수");
    const otherRoom = await newRoom();
    const outsider = await enterOk("외부인", "1234", otherRoom);
    const input = { content: "자료 조사", assigneeId: minsu.participant.id };

    for (const token of [undefined, "forged.token", outsider.sessionToken]) {
      expect(await t.board.createTask(roomId, token, input)).toEqual({
        ok: false,
        status: "viewer",
      });
    }
    expect((await t.board.getRoomView(roomId))?.tasks).toEqual([]);
  });

  it("reports a missing room", async () => {
    const minsu = await enterOk("민수");
    const result = await t.board.createTask("ZZZZZZZZZZ", minsu.sessionToken, {
      content: "자료 조사",
      assigneeId: minsu.participant.id,
    });
    expect(result).toEqual({ ok: false, status: "room_not_found" });
  });
});

describe("overdue tasks in the room view", () => {
  it("marks a not-done task whose due date is before today (KST) as overdue", async () => {
    // Clock: 2026-03-02 10:00 KST.
    const minsu = await enterOk("민수");
    for (const dueDate of ["2026-03-01", "2026-03-02", "2026-03-03", null]) {
      await t.board.createTask(roomId, minsu.sessionToken, {
        content: `due ${dueDate}`,
        assigneeId: minsu.participant.id,
        dueDate,
      });
      t.clock.advance(1000);
    }
    const view = await t.board.getRoomView(roomId);
    expect(view?.tasks.map((task) => [task.dueDate, task.overdue])).toEqual([
      ["2026-03-01", true],
      ["2026-03-02", false],
      ["2026-03-03", false],
      [null, false],
    ]);
  });

  it("uses the KST date of the clock, so a task becomes overdue after KST midnight", async () => {
    // 2026-03-02 23:30 KST is still 2026-03-02 in KST (but 14:30 UTC).
    t.clock.advance(13.5 * 60 * 60 * 1000);
    const minsu = await enterOk("민수");
    await t.board.createTask(roomId, minsu.sessionToken, {
      content: "오늘 마감",
      assigneeId: minsu.participant.id,
      dueDate: "2026-03-02",
    });
    expect((await t.board.getRoomView(roomId))?.tasks[0].overdue).toBe(false);

    t.clock.advance(60 * 60 * 1000); // 2026-03-03 00:30 KST
    expect((await t.board.getRoomView(roomId))?.tasks[0].overdue).toBe(true);
  });
});
