import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";

let t: Awaited<ReturnType<typeof makeBoard>>;
let roomId: string;

const D1 = "2026-03-03";
const D2 = "2026-03-04";

/** Room on two consecutive dates (3/3, 3/4), 09:00~18:00 KST. */
async function newRoom() {
  const result = await t.board.createRoom({
    title: "캡스톤 회의",
    candidateDates: [D2, D1],
    startMinute: 9 * 60,
    endMinute: 18 * 60,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.roomId;
}

/** Enters `nickname` and saves `slots` as their availability. */
async function participantAvailable(nickname: string, slots: [string, number][]) {
  const entry = await t.board.enter(roomId, { nickname, pin: "1234" });
  if (!entry.ok) throw new Error(`entry failed: ${JSON.stringify(entry)}`);
  const saved = await t.board.saveAvailability(
    roomId,
    entry.sessionToken,
    slots.map(([date, startMinute]) => ({ date, startMinute })),
  );
  if (!saved.ok) throw new Error(`save failed: ${JSON.stringify(saved)}`);
}

/** Slots from `from` to `to` (minutes, end exclusive) on `date`. */
function span(date: string, from: number, to: number): [string, number][] {
  const out: [string, number][] = [];
  for (let m = from; m < to; m += 30) out.push([date, m]);
  return out;
}

async function bestWindows() {
  return (await t.board.getRoomView(roomId))?.bestWindows;
}

beforeEach(async () => {
  t = await makeBoard();
  roomId = await newRoom();
});
afterEach(async () => {
  await t.close();
});

describe("best windows in the room view", () => {
  it("merges the slots everyone shares into one window instead of 30-minute pieces", async () => {
    for (const name of ["민수", "지영", "현우", "수진"]) {
      await participantAvailable(name, span(D1, 14 * 60, 15 * 60 + 30));
    }
    expect(await bestWindows()).toEqual([
      { date: D1, startMinute: 840, endMinute: 930, availableCount: 4 },
    ]);
  });

  it("ranks by available count, then longer window, then earlier date and time", async () => {
    const shared = [
      ...span(D2, 10 * 60, 11 * 60),
      ...span(D1, 13 * 60, 14 * 60),
      ...span(D1, 15 * 60, 16 * 60 + 30),
    ];
    await participantAvailable("민수", [...span(D1, 9 * 60, 12 * 60), ...shared]);
    await participantAvailable("지영", shared);
    expect(await bestWindows()).toEqual([
      { date: D1, startMinute: 900, endMinute: 990, availableCount: 2 },
      { date: D1, startMinute: 780, endMinute: 840, availableCount: 2 },
      { date: D2, startMinute: 600, endMinute: 660, availableCount: 2 },
    ]);
  });

  it("does not join the last slot of one date with the first slot of the next", async () => {
    await participantAvailable("민수", [...span(D1, 17 * 60, 18 * 60), ...span(D2, 9 * 60, 10 * 60)]);
    expect(await bestWindows()).toEqual([
      { date: D1, startMinute: 1020, endMinute: 1080, availableCount: 1 },
      { date: D2, startMinute: 540, endMinute: 600, availableCount: 1 },
    ]);
  });

  it("joins consecutive slots with the same count even when different people are available", async () => {
    await participantAvailable("민수", span(D1, 14 * 60, 15 * 60));
    await participantAvailable("지영", span(D1, 14 * 60, 14 * 60 + 30));
    await participantAvailable("현우", span(D1, 14 * 60 + 30, 15 * 60));
    expect(await bestWindows()).toEqual([
      { date: D1, startMinute: 840, endMinute: 900, availableCount: 2 },
    ]);
  });

  it("is empty while nobody has entered any availability", async () => {
    expect(await bestWindows()).toEqual([]);
    await participantAvailable("민수", []);
    expect(await bestWindows()).toEqual([]);
  });

  it("returns only as many windows as exist when there are fewer than 3", async () => {
    await participantAvailable("민수", span(D1, 14 * 60, 15 * 60));
    await participantAvailable("지영", span(D1, 14 * 60, 14 * 60 + 30));
    expect(await bestWindows()).toEqual([
      { date: D1, startMinute: 840, endMinute: 870, availableCount: 2 },
      { date: D1, startMinute: 870, endMinute: 900, availableCount: 1 },
    ]);
  });

  it("reflects a participant's changed availability after they save again", async () => {
    await participantAvailable("민수", span(D1, 14 * 60, 15 * 60));
    const entry = await t.board.enter(roomId, { nickname: "민수", pin: "1234" });
    if (!entry.ok) throw new Error("re-entry failed");
    await t.board.saveAvailability(roomId, entry.sessionToken, [{ date: D2, startMinute: 600 }]);
    expect(await bestWindows()).toEqual([
      { date: D2, startMinute: 600, endMinute: 630, availableCount: 1 },
    ]);
  });
});
