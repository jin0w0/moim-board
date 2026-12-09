import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";

let t: Awaited<ReturnType<typeof makeBoard>>;
let roomId: string;

/** Room on 3/3 and 3/5, 09:00~12:00 KST. */
async function newRoom() {
  const result = await t.board.createRoom({
    title: "캡스톤 회의",
    candidateDates: ["2026-03-05", "2026-03-03"],
    startMinute: 9 * 60,
    endMinute: 12 * 60,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.roomId;
}

async function enterToken(nickname: string, room = roomId) {
  const result = await t.board.enter(room, { nickname, pin: "1234" });
  if (!result.ok) throw new Error(`entry failed: ${JSON.stringify(result)}`);
  return result.sessionToken;
}

async function myAvailability(token?: string) {
  return (await t.board.getRoomView(roomId, token))?.myAvailability;
}

beforeEach(async () => {
  t = await makeBoard();
  roomId = await newRoom();
});
afterEach(async () => {
  await t.close();
});

describe("saveAvailability", () => {
  it("shows the saved slots as my availability in the room view", async () => {
    const token = await enterToken("민수");
    const result = await t.board.saveAvailability(roomId, token, [
      { date: "2026-03-05", startMinute: 540 },
      { date: "2026-03-03", startMinute: 630 },
      { date: "2026-03-03", startMinute: 600 },
    ]);
    expect(result).toEqual({ ok: true });
    expect(await myAvailability(token)).toEqual([
      { date: "2026-03-03", startMinute: 600 },
      { date: "2026-03-03", startMinute: 630 },
      { date: "2026-03-05", startMinute: 540 },
    ]);
  });

  it("replaces the previous selection completely when saved again", async () => {
    const token = await enterToken("민수");
    await t.board.saveAvailability(roomId, token, [
      { date: "2026-03-03", startMinute: 540 },
      { date: "2026-03-03", startMinute: 570 },
    ]);
    const again = await t.board.saveAvailability(roomId, token, [
      { date: "2026-03-03", startMinute: 570 },
      { date: "2026-03-05", startMinute: 690 },
    ]);
    expect(again).toEqual({ ok: true });
    expect(await myAvailability(token)).toEqual([
      { date: "2026-03-03", startMinute: 570 },
      { date: "2026-03-05", startMinute: 690 },
    ]);
  });

  it("saves an empty list, clearing my availability", async () => {
    const token = await enterToken("민수");
    await t.board.saveAvailability(roomId, token, [{ date: "2026-03-03", startMinute: 540 }]);
    expect(await t.board.saveAvailability(roomId, token, [])).toEqual({ ok: true });
    expect(await myAvailability(token)).toEqual([]);
  });

  it("leaves other participants' availability alone", async () => {
    const minsu = await enterToken("민수");
    const jiyoung = await enterToken("지영");
    await t.board.saveAvailability(roomId, minsu, [{ date: "2026-03-03", startMinute: 540 }]);
    await t.board.saveAvailability(roomId, jiyoung, [{ date: "2026-03-05", startMinute: 600 }]);
    await t.board.saveAvailability(roomId, jiyoung, []);
    expect(await myAvailability(minsu)).toEqual([{ date: "2026-03-03", startMinute: 540 }]);
  });

  it("rejects a Viewer", async () => {
    const slots = [{ date: "2026-03-03", startMinute: 540 }];
    expect(await t.board.saveAvailability(roomId, undefined, slots)).toEqual({
      ok: false,
      status: "viewer",
    });
    expect(await t.board.saveAvailability(roomId, "forged.token", slots)).toEqual({
      ok: false,
      status: "viewer",
    });
    expect(await myAvailability()).toEqual([]);
  });

  it("rejects a participant of another room, leaving their own availability alone", async () => {
    const otherRoom = await newRoom();
    const outsider = await enterToken("민수", otherRoom);
    await t.board.saveAvailability(otherRoom, outsider, [{ date: "2026-03-03", startMinute: 540 }]);

    const result = await t.board.saveAvailability(roomId, outsider, [
      { date: "2026-03-05", startMinute: 600 },
    ]);
    expect(result).toEqual({ ok: false, status: "viewer" });
    expect((await t.board.getRoomView(otherRoom, outsider))?.myAvailability).toEqual([
      { date: "2026-03-03", startMinute: 540 },
    ]);
  });

  // Room: 3/3 and 3/5, 09:00~12:00, so the last Slot starts at 11:30 (690).
  it.each([
    ["a date that is not a candidate date", { date: "2026-03-04", startMinute: 600 }],
    ["a slot before the time range", { date: "2026-03-03", startMinute: 510 }],
    ["a slot starting at the end of the range", { date: "2026-03-03", startMinute: 720 }],
    ["a time not on a 30-minute boundary", { date: "2026-03-03", startMinute: 615 }],
    ["a non-integer minute", { date: "2026-03-03", startMinute: 600.5 }],
    ["a malformed slot", { date: "3/3", startMinute: "600" }],
  ])("rejects the whole save when it contains %s", async (_, bad) => {
    const token = await enterToken("민수");
    await t.board.saveAvailability(roomId, token, [{ date: "2026-03-05", startMinute: 540 }]);

    const result = await t.board.saveAvailability(roomId, token, [
      { date: "2026-03-03", startMinute: 540 },
      bad,
    ]);
    expect(result).toEqual({ ok: false, status: "invalid" });
    expect(await myAvailability(token)).toEqual([{ date: "2026-03-05", startMinute: 540 }]);
  });

  it("reports a missing room", async () => {
    const token = await enterToken("민수");
    expect(
      await t.board.saveAvailability("ZZZZZZZZZZ", token, [{ date: "2026-03-03", startMinute: 540 }]),
    ).toEqual({ ok: false, status: "room_not_found" });
  });

  it("rejects a Viewer before looking at the slots", async () => {
    expect(await t.board.saveAvailability(roomId, undefined, "not slots")).toEqual({
      ok: false,
      status: "viewer",
    });
  });

  it("rejects input that is not a list of slots", async () => {
    const token = await enterToken("민수");
    expect(await t.board.saveAvailability(roomId, token, { slots: [] })).toEqual({
      ok: false,
      status: "invalid",
    });
  });

  it("saves a slot listed twice once", async () => {
    const token = await enterToken("민수");
    const slot = { date: "2026-03-03", startMinute: 690 };
    expect(await t.board.saveAvailability(roomId, token, [slot, { ...slot }])).toEqual({ ok: true });
    expect(await myAvailability(token)).toEqual([slot]);
  });

  it("shows no availability to a Viewer", async () => {
    const token = await enterToken("민수");
    await t.board.saveAvailability(roomId, token, [{ date: "2026-03-03", startMinute: 540 }]);
    expect(await myAvailability(undefined)).toEqual([]);
  });
});
