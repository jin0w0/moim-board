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

  it("rejects a Viewer before looking at the input", async () => {
    expect(await t.board.createTask(roomId, undefined, { content: "", assigneeId: "" })).toEqual({
      ok: false,
      status: "viewer",
    });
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

/** Creates a task assigned to `who` and returns its ID. */
async function createTaskOk(who: Awaited<ReturnType<typeof enterOk>>, content = "자료 조사") {
  const result = await t.board.createTask(roomId, who.sessionToken, {
    content,
    assigneeId: who.participant.id,
  });
  if (!result.ok) throw new Error(`createTask failed: ${JSON.stringify(result)}`);
  return result.task.id;
}

describe("setTaskStatus", () => {
  it("writes the target status, and done can go back to todo", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    const statusInView = async () => (await t.board.getRoomView(roomId))?.tasks[0].status;

    for (const status of ["doing", "done", "todo"] as const) {
      const result = await t.board.setTaskStatus(roomId, minsu.sessionToken, taskId, status);
      expect(result).toEqual({ ok: true, task: expect.objectContaining({ id: taskId, status }) });
      expect(await statusInView()).toBe(status);
    }
  });

  it("keeps the last value when two participants write the same task", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    const taskId = await createTaskOk(minsu);

    await t.board.setTaskStatus(roomId, minsu.sessionToken, taskId, "doing");
    await t.board.setTaskStatus(roomId, jiyoung.sessionToken, taskId, "done");

    expect((await t.board.getRoomView(roomId))?.tasks[0].status).toBe("done");
  });

  it("reports a missing task, or one in another room, as task_not_found", async () => {
    const minsu = await enterOk("민수");
    await createTaskOk(minsu);
    const otherRoom = await newRoom();
    const outsider = await enterOk("외부인", "1234", otherRoom);
    const otherTask = await t.board.createTask(otherRoom, outsider.sessionToken, {
      content: "남의 할 일",
      assigneeId: outsider.participant.id,
    });
    if (!otherTask.ok) throw new Error("setup");

    for (const taskId of [
      "00000000-0000-4000-8000-000000000000",
      "not-a-uuid",
      otherTask.task.id,
    ]) {
      expect(await t.board.setTaskStatus(roomId, minsu.sessionToken, taskId, "done")).toEqual({
        ok: false,
        status: "task_not_found",
      });
    }
    const otherView = await t.board.getRoomView(otherRoom);
    expect(otherView?.tasks[0].status).toBe("todo");
  });

  it("rejects a Viewer (no token, forged token, or another room's session)", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    const otherRoom = await newRoom();
    const outsider = await enterOk("외부인", "1234", otherRoom);

    for (const token of [undefined, "forged.token", outsider.sessionToken]) {
      expect(await t.board.setTaskStatus(roomId, token, taskId, "done")).toEqual({
        ok: false,
        status: "viewer",
      });
    }
    expect((await t.board.getRoomView(roomId))?.tasks[0].status).toBe("todo");
  });

  it("rejects a Viewer before looking at the target status", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    expect(await t.board.setTaskStatus(roomId, undefined, taskId, "finished")).toEqual({
      ok: false,
      status: "viewer",
    });
  });

  it("rejects a value that is not a TaskStatus", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    for (const status of ["finished", "", null, 2]) {
      expect(await t.board.setTaskStatus(roomId, minsu.sessionToken, taskId, status)).toEqual({
        ok: false,
        status: "invalid",
      });
    }
    expect((await t.board.getRoomView(roomId))?.tasks[0].status).toBe("todo");
  });

  it("reports a missing room", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    expect(
      await t.board.setTaskStatus("ZZZZZZZZZZ", minsu.sessionToken, taskId, "done"),
    ).toEqual({ ok: false, status: "room_not_found" });
  });

  it("clears the overdue flag when a past-due task is done, and restores it when reopened", async () => {
    // Clock: 2026-03-02 10:00 KST; due 2026-03-01 is in the past.
    const minsu = await enterOk("민수");
    const result = await t.board.createTask(roomId, minsu.sessionToken, {
      content: "지난 마감",
      assigneeId: minsu.participant.id,
      dueDate: "2026-03-01",
    });
    if (!result.ok) throw new Error("setup");
    const overdue = async () => (await t.board.getRoomView(roomId))?.tasks[0].overdue;
    expect(await overdue()).toBe(true);

    await t.board.setTaskStatus(roomId, minsu.sessionToken, result.task.id, "done");
    expect(await overdue()).toBe(false);

    await t.board.setTaskStatus(roomId, minsu.sessionToken, result.task.id, "doing");
    expect(await overdue()).toBe(true);
  });
});

describe("deleteTask", () => {
  it("removes the task from the list, whoever the assignee is", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    const first = await createTaskOk(minsu, "첫째");
    t.clock.advance(1000);
    await createTaskOk(minsu, "둘째");

    expect(await t.board.deleteTask(roomId, jiyoung.sessionToken, first)).toEqual({ ok: true });

    const view = await t.board.getRoomView(roomId);
    expect(view?.tasks.map((task) => task.content)).toEqual(["둘째"]);
  });

  it("reports an already deleted, missing, or other room's task as task_not_found", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    const otherRoom = await newRoom();
    const outsider = await enterOk("외부인", "1234", otherRoom);
    const otherTask = await t.board.createTask(otherRoom, outsider.sessionToken, {
      content: "남의 할 일",
      assigneeId: outsider.participant.id,
    });
    if (!otherTask.ok) throw new Error("setup");

    expect(await t.board.deleteTask(roomId, minsu.sessionToken, taskId)).toEqual({ ok: true });
    for (const id of [taskId, "not-a-uuid", otherTask.task.id]) {
      expect(await t.board.deleteTask(roomId, minsu.sessionToken, id)).toEqual({
        ok: false,
        status: "task_not_found",
      });
    }
    expect((await t.board.getRoomView(otherRoom))?.tasks).toHaveLength(1);
  });

  it("rejects a Viewer (no token, forged token, or another room's session)", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    const otherRoom = await newRoom();
    const outsider = await enterOk("외부인", "1234", otherRoom);

    for (const token of [undefined, "forged.token", outsider.sessionToken]) {
      expect(await t.board.deleteTask(roomId, token, taskId)).toEqual({
        ok: false,
        status: "viewer",
      });
    }
    expect((await t.board.getRoomView(roomId))?.tasks).toHaveLength(1);
  });

  it("reports a missing room", async () => {
    const minsu = await enterOk("민수");
    const taskId = await createTaskOk(minsu);
    expect(await t.board.deleteTask("ZZZZZZZZZZ", minsu.sessionToken, taskId)).toEqual({
      ok: false,
      status: "room_not_found",
    });
  });
});
