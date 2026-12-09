import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";

let t: Awaited<ReturnType<typeof makeBoard>>;
let roomId: string;

/** Room on 3/3 and 3/5, 09:00~10:00 KST (2 Slots per date). */
async function newRoom() {
  const result = await t.board.createRoom({
    title: "캡스톤 회의",
    candidateDates: ["2026-03-05", "2026-03-03"],
    startMinute: 9 * 60,
    endMinute: 10 * 60,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.roomId;
}

async function enter(nickname: string, room = roomId) {
  const result = await t.board.enter(room, { nickname, pin: "1234" });
  if (!result.ok) throw new Error(`entry failed: ${JSON.stringify(result)}`);
  t.clock.advance(1000); // distinct created_at keeps entry order deterministic
  return { id: result.participant.id, token: result.sessionToken };
}

beforeEach(async () => {
  t = await makeBoard();
  roomId = await newRoom();
});
afterEach(async () => {
  await t.close();
});

describe("getRoomView slotAvailability", () => {
  it("lists, for every Slot of the room, the Participants available then", async () => {
    const minsu = await enter("민수");
    const jiyoung = await enter("지영");
    await t.board.saveAvailability(roomId, minsu.token, [
      { date: "2026-03-03", startMinute: 540 },
      { date: "2026-03-05", startMinute: 570 },
    ]);
    await t.board.saveAvailability(roomId, jiyoung.token, [
      { date: "2026-03-03", startMinute: 540 },
      { date: "2026-03-03", startMinute: 570 },
    ]);

    const view = await t.board.getRoomView(roomId);
    expect(view?.slotAvailability).toEqual([
      { date: "2026-03-03", startMinute: 540, participantIds: [minsu.id, jiyoung.id] },
      { date: "2026-03-03", startMinute: 570, participantIds: [jiyoung.id] },
      { date: "2026-03-05", startMinute: 540, participantIds: [] },
      { date: "2026-03-05", startMinute: 570, participantIds: [minsu.id] },
    ]);
  });

  it("reflects a re-save, and Viewers and Participants see the same aggregation", async () => {
    const minsu = await enter("민수");
    await t.board.saveAvailability(roomId, minsu.token, [{ date: "2026-03-03", startMinute: 540 }]);
    await t.board.saveAvailability(roomId, minsu.token, [{ date: "2026-03-05", startMinute: 540 }]);

    const asViewer = await t.board.getRoomView(roomId);
    const asMinsu = await t.board.getRoomView(roomId, minsu.token);
    const available = asViewer?.slotAvailability
      .filter((s) => s.participantIds.length > 0)
      .map((s) => `${s.date}@${s.startMinute}`);
    expect(available).toEqual(["2026-03-05@540"]);
    expect(asMinsu?.slotAvailability).toEqual(asViewer?.slotAvailability);
  });

  it("keeps Participants with no saved availability in the participant list (the denominator)", async () => {
    const minsu = await enter("민수");
    const jiyoung = await enter("지영");
    await t.board.saveAvailability(roomId, minsu.token, [{ date: "2026-03-03", startMinute: 540 }]);

    const view = await t.board.getRoomView(roomId);
    expect(view?.participants.map((p) => p.id)).toEqual([minsu.id, jiyoung.id]);
    expect(view?.slotAvailability.every((s) => !s.participantIds.includes(jiyoung.id))).toBe(true);
  });

  it("ignores availability saved in another room", async () => {
    const other = await newRoom();
    const elsewhere = await enter("민수", other);
    await t.board.saveAvailability(other, elsewhere.token, [{ date: "2026-03-03", startMinute: 540 }]);

    const view = await t.board.getRoomView(roomId);
    expect(view?.slotAvailability.every((s) => s.participantIds.length === 0)).toBe(true);
  });
});
