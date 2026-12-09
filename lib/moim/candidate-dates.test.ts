import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";

let t: Awaited<ReturnType<typeof makeBoard>>;
beforeEach(async () => {
  t = await makeBoard();
});
afterEach(async () => {
  await t.close();
});

// Clock: 2026-03-02 10:00 KST.
async function makeRoom(candidateDates: string[]) {
  const result = await t.board.createRoom({
    title: "캡스톤 회의",
    candidateDates,
    startMinute: 9 * 60,
    endMinute: 10 * 60,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.roomId;
}

async function enterOk(roomId: string, nickname: string) {
  const result = await t.board.enter(roomId, { nickname, pin: "1234" });
  if (!result.ok) throw new Error(`entry failed: ${JSON.stringify(result)}`);
  return result.sessionToken;
}

const march = (days: string[]) => days.map((d) => `2026-03-${d}`);

describe("addCandidateDate", () => {
  it("adds the date in order and gives it empty Slots in the slot aggregation", async () => {
    const roomId = await makeRoom(march(["03", "05"]));
    const token = await enterOk(roomId, "민수");

    const result = await t.board.addCandidateDate(roomId, token, "2026-03-04");
    expect(result).toEqual({ ok: true, candidateDates: march(["03", "04", "05"]) });

    const view = await t.board.getRoomView(roomId);
    expect(view?.room.candidateDates).toEqual(march(["03", "04", "05"]));
    expect(view?.slotAvailability.filter((s) => s.date === "2026-03-04")).toEqual([
      { date: "2026-03-04", startMinute: 540, participantIds: [] },
      { date: "2026-03-04", startMinute: 570, participantIds: [] },
    ]);
  });

  it.each([
    ["yesterday (KST)", "2026-03-01"],
    ["a non-existent date", "2026-02-30"],
    ["a malformed date", "2026/03/04"],
    ["missing", undefined],
  ])("rejects %s as `invalid` and changes nothing", async (_, date) => {
    const roomId = await makeRoom(march(["03"]));
    const token = await enterOk(roomId, "민수");

    expect(await t.board.addCandidateDate(roomId, token, date)).toEqual({
      ok: false,
      status: "invalid",
      errors: { date: expect.any(String) },
    });
    expect((await t.board.getRoomView(roomId))?.room.candidateDates).toEqual(march(["03"]));
  });

  it("accepts today (KST)", async () => {
    const roomId = await makeRoom(march(["03"]));
    const token = await enterOk(roomId, "민수");
    expect(await t.board.addCandidateDate(roomId, token, "2026-03-02")).toEqual({
      ok: true,
      candidateDates: march(["02", "03"]),
    });
  });

  it("succeeds without change for a date the room already has", async () => {
    const roomId = await makeRoom(march(["03", "05"]));
    const token = await enterOk(roomId, "민수");
    expect(await t.board.addCandidateDate(roomId, token, "2026-03-05")).toEqual({
      ok: true,
      candidateDates: march(["03", "05"]),
    });
    expect((await t.board.getRoomView(roomId))?.room.candidateDates).toEqual(march(["03", "05"]));
  });

  it("tells `too_many_dates` when the room already has 7 dates", async () => {
    const seven = march(["03", "04", "05", "06", "07", "08", "09"]);
    const roomId = await makeRoom(seven);
    const token = await enterOk(roomId, "민수");
    expect(await t.board.addCandidateDate(roomId, token, "2026-03-10")).toEqual({
      ok: false,
      status: "too_many_dates",
    });
    expect((await t.board.getRoomView(roomId))?.room.candidateDates).toEqual(seven);
  });

  it("still succeeds for an existing date in a room with 7 dates", async () => {
    const seven = march(["03", "04", "05", "06", "07", "08", "09"]);
    const roomId = await makeRoom(seven);
    const token = await enterOk(roomId, "민수");
    expect(await t.board.addCandidateDate(roomId, token, "2026-03-09")).toEqual({
      ok: true,
      candidateDates: seven,
    });
  });

  it("tells a Viewer `viewer` (before checking the date) and changes nothing", async () => {
    const roomId = await makeRoom(march(["03"]));
    expect(await t.board.addCandidateDate(roomId, undefined, "2026-03-04")).toEqual({
      ok: false,
      status: "viewer",
    });
    expect(await t.board.addCandidateDate(roomId, "not-a-token", "bad")).toEqual({
      ok: false,
      status: "viewer",
    });
    expect((await t.board.getRoomView(roomId))?.room.candidateDates).toEqual(march(["03"]));
  });

  it("tells `room_not_found` for a missing room", async () => {
    const roomId = await makeRoom(march(["03"]));
    const token = await enterOk(roomId, "민수");
    expect(await t.board.addCandidateDate("abcdefghij", token, "2026-03-04")).toEqual({
      ok: false,
      status: "room_not_found",
    });
  });

  // PGlite runs one transaction at a time, so these catch a read-modify-write
  // outside a transaction but not a missing FOR UPDATE; on Postgres (Neon) the
  // room row lock in withLockedRoom is what serializes them.
  describe("concurrent additions", () => {
    it("keeps both dates when two Participants add different dates at once", async () => {
      const roomId = await makeRoom(march(["03"]));
      const minsu = await enterOk(roomId, "민수");
      const jiyoung = await enterOk(roomId, "지영");

      const results = await Promise.all([
        t.board.addCandidateDate(roomId, minsu, "2026-03-05"),
        t.board.addCandidateDate(roomId, jiyoung, "2026-03-04"),
      ]);
      expect(results.map((r) => r.ok)).toEqual([true, true]);
      expect((await t.board.getRoomView(roomId))?.room.candidateDates).toEqual(
        march(["03", "04", "05"]),
      );
    });

    it("lets only one of two additions into a room with 6 dates", async () => {
      const roomId = await makeRoom(march(["03", "04", "05", "06", "07", "08"]));
      const minsu = await enterOk(roomId, "민수");
      const jiyoung = await enterOk(roomId, "지영");

      const results = await Promise.all([
        t.board.addCandidateDate(roomId, minsu, "2026-03-10"),
        t.board.addCandidateDate(roomId, jiyoung, "2026-03-11"),
      ]);
      const failures = results.filter((r) => !r.ok);
      expect(failures).toEqual([{ ok: false, status: "too_many_dates" }]);
      const dates = (await t.board.getRoomView(roomId))?.room.candidateDates;
      expect(dates).toHaveLength(7);
    });
  });
});

describe("removeCandidateDate", () => {
  async function save(roomId: string, token: string, slots: [string, number][]) {
    const result = await t.board.saveAvailability(
      roomId,
      token,
      slots.map(([date, startMinute]) => ({ date, startMinute })),
    );
    if (!result.ok) throw new Error(`save failed: ${JSON.stringify(result)}`);
  }

  it("removes the date with every Participant's Slots on it, keeping other dates' Slots", async () => {
    const roomId = await makeRoom(march(["03", "04", "05"]));
    const minsu = await enterOk(roomId, "민수");
    const jiyoung = await enterOk(roomId, "지영");
    await save(roomId, minsu, [["2026-03-03", 540], ["2026-03-04", 540], ["2026-03-04", 570]]);
    await save(roomId, jiyoung, [["2026-03-04", 540], ["2026-03-05", 570]]);

    const result = await t.board.removeCandidateDate(roomId, minsu, "2026-03-04");
    expect(result).toEqual({ ok: true, candidateDates: march(["03", "05"]) });

    const view = await t.board.getRoomView(roomId, minsu);
    expect(view?.room.candidateDates).toEqual(march(["03", "05"]));
    expect(view?.myAvailability).toEqual([{ date: "2026-03-03", startMinute: 540 }]);
    expect((await t.board.getRoomView(roomId, jiyoung))?.myAvailability).toEqual([
      { date: "2026-03-05", startMinute: 570 },
    ]);
  });

  it("recomputes Best Windows and the slot aggregation from the remaining dates", async () => {
    const roomId = await makeRoom(march(["03", "04"]));
    const minsu = await enterOk(roomId, "민수");
    const jiyoung = await enterOk(roomId, "지영");
    await save(roomId, minsu, [["2026-03-03", 540], ["2026-03-04", 540], ["2026-03-04", 570]]);
    await save(roomId, jiyoung, [["2026-03-04", 540], ["2026-03-04", 570]]);

    await t.board.removeCandidateDate(roomId, minsu, "2026-03-04");

    const view = await t.board.getRoomView(roomId);
    expect(view?.bestWindows).toEqual([
      { date: "2026-03-03", startMinute: 540, endMinute: 570, availableCount: 1 },
    ]);
    expect(view?.slotAvailability).toEqual([
      { date: "2026-03-03", startMinute: 540, participantIds: [expect.any(String)] },
      { date: "2026-03-03", startMinute: 570, participantIds: [] },
    ]);
  });

  it("brings the date back empty when it is added again", async () => {
    const roomId = await makeRoom(march(["03", "04"]));
    const minsu = await enterOk(roomId, "민수");
    await save(roomId, minsu, [["2026-03-04", 540]]);

    await t.board.removeCandidateDate(roomId, minsu, "2026-03-04");
    await t.board.addCandidateDate(roomId, minsu, "2026-03-04");

    const view = await t.board.getRoomView(roomId, minsu);
    expect(view?.room.candidateDates).toEqual(march(["03", "04"]));
    expect(view?.myAvailability).toEqual([]);
    expect(view?.slotAvailability.every((s) => s.participantIds.length === 0)).toBe(true);
  });

  it("succeeds without change for a date the room does not have", async () => {
    const roomId = await makeRoom(march(["03", "05"]));
    const minsu = await enterOk(roomId, "민수");
    await save(roomId, minsu, [["2026-03-03", 540]]);

    expect(await t.board.removeCandidateDate(roomId, minsu, "2026-03-04")).toEqual({
      ok: true,
      candidateDates: march(["03", "05"]),
    });
    const view = await t.board.getRoomView(roomId, minsu);
    expect(view?.room.candidateDates).toEqual(march(["03", "05"]));
    expect(view?.myAvailability).toEqual([{ date: "2026-03-03", startMinute: 540 }]);
  });

  it("tells `last_date` for the room's only date and keeps its Slots", async () => {
    const roomId = await makeRoom(march(["03"]));
    const minsu = await enterOk(roomId, "민수");
    await save(roomId, minsu, [["2026-03-03", 540]]);

    expect(await t.board.removeCandidateDate(roomId, minsu, "2026-03-03")).toEqual({
      ok: false,
      status: "last_date",
    });
    const view = await t.board.getRoomView(roomId, minsu);
    expect(view?.room.candidateDates).toEqual(march(["03"]));
    expect(view?.myAvailability).toEqual([{ date: "2026-03-03", startMinute: 540 }]);
  });

  it("removes a date that has already passed", async () => {
    const roomId = await makeRoom(march(["03", "05"]));
    const minsu = await enterOk(roomId, "민수");
    t.clock.advance(2 * 24 * 60 * 60 * 1000); // now 2026-03-04 KST

    expect(await t.board.removeCandidateDate(roomId, minsu, "2026-03-03")).toEqual({
      ok: true,
      candidateDates: march(["05"]),
    });
  });

  it("leaves other rooms' Slots on the same date alone", async () => {
    const roomA = await makeRoom(march(["03", "04"]));
    const roomB = await makeRoom(march(["03", "04"]));
    const minsuA = await enterOk(roomA, "민수");
    const minsuB = await enterOk(roomB, "민수");
    await save(roomB, minsuB, [["2026-03-04", 540]]);

    await t.board.removeCandidateDate(roomA, minsuA, "2026-03-04");

    expect((await t.board.getRoomView(roomB, minsuB))?.myAvailability).toEqual([
      { date: "2026-03-04", startMinute: 540 },
    ]);
  });

  it("makes a later save with a Slot on the removed date `invalid`", async () => {
    const roomId = await makeRoom(march(["03", "04"]));
    const minsu = await enterOk(roomId, "민수");
    await t.board.removeCandidateDate(roomId, minsu, "2026-03-04");

    expect(
      await t.board.saveAvailability(roomId, minsu, [
        { date: "2026-03-03", startMinute: 540 },
        { date: "2026-03-04", startMinute: 540 },
      ]),
    ).toEqual({ ok: false, status: "invalid" });
  });

  it.each([
    ["a non-existent date", "2026-02-30"],
    ["a malformed date", "2026/03/04"],
    ["missing", undefined],
  ])("rejects %s as `invalid`", async (_, date) => {
    const roomId = await makeRoom(march(["03", "04"]));
    const minsu = await enterOk(roomId, "민수");
    expect(await t.board.removeCandidateDate(roomId, minsu, date)).toEqual({
      ok: false,
      status: "invalid",
      errors: { date: expect.any(String) },
    });
  });

  it("tells a Viewer `viewer` (before checking the date) and changes nothing", async () => {
    const roomId = await makeRoom(march(["03", "04"]));
    expect(await t.board.removeCandidateDate(roomId, undefined, "2026-03-04")).toEqual({
      ok: false,
      status: "viewer",
    });
    expect(await t.board.removeCandidateDate(roomId, "not-a-token", "bad")).toEqual({
      ok: false,
      status: "viewer",
    });
    expect((await t.board.getRoomView(roomId))?.room.candidateDates).toEqual(march(["03", "04"]));
  });

  it("tells `room_not_found` for a missing room", async () => {
    const roomId = await makeRoom(march(["03", "04"]));
    const minsu = await enterOk(roomId, "민수");
    expect(await t.board.removeCandidateDate("abcdefghij", minsu, "2026-03-04")).toEqual({
      ok: false,
      status: "room_not_found",
    });
  });

  // PGlite runs one transaction at a time, so this catches a check made
  // outside the transaction but not a missing FOR UPDATE; on Postgres (Neon)
  // the room row lock in withLockedRoom is what serializes the two removals.
  it("lets only one of two concurrent removals from a room with 2 dates succeed", async () => {
    const roomId = await makeRoom(march(["03", "04"]));
    const minsu = await enterOk(roomId, "민수");
    const jiyoung = await enterOk(roomId, "지영");

    const results = await Promise.all([
      t.board.removeCandidateDate(roomId, minsu, "2026-03-03"),
      t.board.removeCandidateDate(roomId, jiyoung, "2026-03-04"),
    ]);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, status: "last_date" }]);
    expect((await t.board.getRoomView(roomId))?.room.candidateDates).toHaveLength(1);
  });
});
