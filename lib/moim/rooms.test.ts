import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";

let t: Awaited<ReturnType<typeof makeBoard>>;
beforeEach(async () => {
  t = await makeBoard();
});
afterEach(async () => {
  await t.close();
});

const valid = {
  title: "캡스톤 회의",
  candidateDates: ["2026-03-05", "2026-03-03"],
  startMinute: 9 * 60,
  endMinute: 18 * 60,
};

describe("createRoom", () => {
  it("creates a room that the room view shows", async () => {
    const result = await t.board.createRoom(valid);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));

    const view = await t.board.getRoomView(result.roomId);
    expect(view?.room).toEqual({
      id: result.roomId,
      title: "캡스톤 회의",
      candidateDates: ["2026-03-03", "2026-03-05"],
      startMinute: 540,
      endMinute: 1080,
    });
  });

  it("gives the room a 10-character nanoid ID", async () => {
    const a = await t.board.createRoom(valid);
    const b = await t.board.createRoom(valid);
    if (!a.ok || !b.ok) throw new Error("expected rooms to be created");
    expect(a.roomId).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect(b.roomId).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect(a.roomId).not.toBe(b.roomId);
  });

  it("trims the title", async () => {
    const result = await t.board.createRoom({ ...valid, title: "  스터디  " });
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const view = await t.board.getRoomView(result.roomId);
    expect(view?.room.title).toBe("스터디");
  });

  describe("title", () => {
    it.each([
      ["empty", ""],
      ["only spaces", "   "],
      ["51 characters", "가".repeat(51)],
      ["missing", undefined],
    ])("rejects a title that is %s", async (_, title) => {
      const result = await t.board.createRoom({ ...valid, title });
      expect(result).toEqual({ ok: false, status: "invalid", errors: { title: expect.any(String) } });
    });

    it("accepts 1 and 50 characters", async () => {
      expect((await t.board.createRoom({ ...valid, title: "a" })).ok).toBe(true);
      expect(
        (await t.board.createRoom({ ...valid, title: "가".repeat(50) })).ok,
      ).toBe(true);
    });
  });

  describe("candidate dates", () => {
    // Clock: 2026-03-02 10:00 KST.
    it.each([
      ["none", []],
      [
        "8 dates",
        ["03", "04", "05", "06", "07", "08", "09", "10"].map((d) => `2026-03-${d}`),
      ],
      ["a duplicate", ["2026-03-03", "2026-03-03"]],
      ["a past date", ["2026-03-01", "2026-03-03"]],
      ["a non-existent date", ["2026-02-30"]],
      ["a malformed date", ["2026/03/03"]],
      ["not a list", "2026-03-03"],
    ])("rejects %s", async (_, candidateDates) => {
      const result = await t.board.createRoom({ ...valid, candidateDates });
      expect(result).toEqual({
        ok: false,
        status: "invalid",
        errors: { candidateDates: expect.any(String) },
      });
    });

    it("accepts today and 7 non-consecutive dates", async () => {
      const dates = ["02", "04", "06", "09", "11", "16", "30"].map(
        (d) => `2026-03-${d}`,
      );
      expect((await t.board.createRoom({ ...valid, candidateDates: dates })).ok).toBe(
        true,
      );
    });

    it("decides today in KST, not UTC", async () => {
      // 2026-03-02 23:30 UTC is already 2026-03-03 08:30 KST.
      t.clock.advance(
        new Date("2026-03-02T23:30:00Z").getTime() - t.clock.now().getTime(),
      );
      const yesterday = await t.board.createRoom({
        ...valid,
        candidateDates: ["2026-03-02"],
      });
      const today = await t.board.createRoom({
        ...valid,
        candidateDates: ["2026-03-03"],
      });
      expect(yesterday.ok).toBe(false);
      expect(today.ok).toBe(true);
    });
  });

  describe("time range", () => {
    it.each([
      ["not on a 30-minute boundary", 9 * 60 + 15, 18 * 60],
      ["start equal to end", 600, 600],
      ["start after end", 18 * 60, 9 * 60],
      ["past midnight", 22 * 60, 24 * 60 + 30],
      ["negative", -30, 60],
      ["not a number", "09:00", 1080],
    ])("rejects a range %s", async (_, startMinute, endMinute) => {
      const result = await t.board.createRoom({ ...valid, startMinute, endMinute });
      expect(result).toEqual({ ok: false, status: "invalid", errors: { timeRange: expect.any(String) } });
    });

    it("accepts the whole day 00:00~24:00", async () => {
      const result = await t.board.createRoom({
        ...valid,
        startMinute: 0,
        endMinute: 1440,
      });
      expect(result.ok).toBe(true);
    });
  });

  it("reports every invalid field at once and creates nothing", async () => {
    const result = await t.board.createRoom({
      title: "",
      candidateDates: [],
      startMinute: 60,
      endMinute: 30,
    });
    expect(result).toEqual({
      ok: false,
      status: "invalid",
      errors: {
        title: expect.any(String),
        candidateDates: expect.any(String),
        timeRange: expect.any(String),
      },
    });
  });
});

describe("getRoomView", () => {
  it("returns null for a room that does not exist", async () => {
    expect(await t.board.getRoomView("abcdefghij")).toBeNull();
  });

  it("returns null for a malformed room ID", async () => {
    expect(await t.board.getRoomView("../etc")).toBeNull();
  });
});

describe("renameRoom", () => {
  let roomId: string;
  beforeEach(async () => {
    const result = await t.board.createRoom(valid);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    roomId = result.roomId;
  });

  async function enterOk(nickname: string) {
    const result = await t.board.enter(roomId, { nickname, pin: "1234" });
    if (!result.ok) throw new Error(`entry failed: ${JSON.stringify(result)}`);
    return result;
  }

  it("changes the title that the room view shows", async () => {
    const minsu = await enterOk("민수");
    const result = await t.board.renameRoom(roomId, minsu.sessionToken, "캡스톤 최종 회의");
    expect(result).toEqual({
      ok: true,
      room: expect.objectContaining({ id: roomId, title: "캡스톤 최종 회의" }),
    });

    const view = await t.board.getRoomView(roomId);
    expect(view?.room).toEqual({
      id: roomId,
      title: "캡스톤 최종 회의",
      candidateDates: ["2026-03-03", "2026-03-05"],
      startMinute: 540,
      endMinute: 1080,
    });
  });

  it("trims surrounding spaces from the title", async () => {
    const minsu = await enterOk("민수");
    await t.board.renameRoom(roomId, minsu.sessionToken, "  스터디 모임  ");
    expect((await t.board.getRoomView(roomId))?.room.title).toBe("스터디 모임");
  });

  it("rejects an empty or 51-character title and keeps the old one", async () => {
    const minsu = await enterOk("민수");
    for (const title of ["   ", "가".repeat(51), undefined]) {
      const result = await t.board.renameRoom(roomId, minsu.sessionToken, title);
      expect(result).toEqual({
        ok: false,
        status: "invalid",
        errors: { title: expect.any(String) },
      });
    }
    const ok = await t.board.renameRoom(roomId, minsu.sessionToken, "가".repeat(50));
    expect(ok.ok).toBe(true);
    expect((await t.board.getRoomView(roomId))?.room.title).toBe("가".repeat(50));
  });

  it("tells a Viewer `viewer` (before checking the title) and changes nothing", async () => {
    expect(await t.board.renameRoom(roomId, undefined, "새 제목")).toEqual({
      ok: false,
      status: "viewer",
    });
    expect(await t.board.renameRoom(roomId, "not-a-token", "")).toEqual({
      ok: false,
      status: "viewer",
    });
    expect((await t.board.getRoomView(roomId))?.room.title).toBe("캡스톤 회의");
  });

  it("tells `room_not_found` for a missing room", async () => {
    const minsu = await enterOk("민수");
    expect(await t.board.renameRoom("abcdefghij", minsu.sessionToken, "새 제목")).toEqual({
      ok: false,
      status: "room_not_found",
    });
  });

  it("keeps the last title saved when two Participants rename", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    await t.board.renameRoom(roomId, minsu.sessionToken, "민수의 제목");
    await t.board.renameRoom(roomId, jiyoung.sessionToken, "지영의 제목");
    expect((await t.board.getRoomView(roomId))?.room.title).toBe("지영의 제목");
  });
});
