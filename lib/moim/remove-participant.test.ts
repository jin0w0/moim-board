import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";

let t: Awaited<ReturnType<typeof makeBoard>>;
let roomId: string;

async function newRoom() {
  const result = await t.board.createRoom({
    title: "캡스톤 회의",
    candidateDates: ["2026-03-03"],
    startMinute: 9 * 60,
    endMinute: 11 * 60,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.roomId;
}

/** Enters and returns { participant, sessionToken }, failing the test otherwise. */
async function enterOk(nickname: string, pin = "1234", room = roomId) {
  const result = await t.board.enter(room, { nickname, pin });
  if (!result.ok) throw new Error(`entry failed: ${JSON.stringify(result)}`);
  t.clock.advance(1000);
  return result;
}

const NINE = { date: "2026-03-03", startMinute: 9 * 60 };

beforeEach(async () => {
  t = await makeBoard();
  roomId = await newRoom();
}, 30_000);
afterEach(async () => {
  await t.close();
});

describe("removeParticipant", () => {
  it("removes another participant from the list, slot counts and best windows", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    await t.board.saveAvailability(roomId, minsu.sessionToken, [NINE]);
    await t.board.saveAvailability(roomId, jiyoung.sessionToken, [NINE]);

    const result = await t.board.removeParticipant(
      roomId,
      minsu.sessionToken,
      jiyoung.participant.id,
    );
    expect(result).toEqual({ ok: true, removedSelf: false });

    const view = await t.board.getRoomView(roomId, minsu.sessionToken);
    expect(view?.participants).toEqual([minsu.participant]);
    expect(view?.slotAvailability[0]).toEqual({
      ...NINE,
      participantIds: [minsu.participant.id],
    });
    expect(view?.bestWindows[0]).toMatchObject({ date: "2026-03-03", availableCount: 1 });
  });

  it("lets a participant remove themself, after which their session is a Viewer", async () => {
    const minsu = await enterOk("민수");
    await t.board.saveAvailability(roomId, minsu.sessionToken, [NINE]);

    const result = await t.board.removeParticipant(
      roomId,
      minsu.sessionToken,
      minsu.participant.id,
    );
    expect(result).toEqual({ ok: true, removedSelf: true });

    const view = await t.board.getRoomView(roomId, minsu.sessionToken);
    expect(view?.me).toBeNull();
    expect(view?.participants).toEqual([]);
    expect(view?.slotAvailability[0].participantIds).toEqual([]);
  });

  it("treats the removed participant's old token as a Viewer for every change", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    await t.board.removeParticipant(roomId, minsu.sessionToken, jiyoung.participant.id);

    expect(await t.board.saveAvailability(roomId, jiyoung.sessionToken, [NINE])).toEqual({
      ok: false,
      status: "viewer",
    });
    expect(
      await t.board.createTask(roomId, jiyoung.sessionToken, {
        content: "자료 조사",
        assigneeId: minsu.participant.id,
      }),
    ).toEqual({ ok: false, status: "viewer" });
  });

  it("frees the nickname for anyone with a new PIN", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영", "1111");
    await t.board.removeParticipant(roomId, minsu.sessionToken, jiyoung.participant.id);

    const again = await t.board.enter(roomId, { nickname: "지영", pin: "2222" });
    expect(again).toMatchObject({ ok: true, status: "created" });
    if (again.ok) expect(again.participant.id).not.toBe(jiyoung.participant.id);
  });

  it("refuses while the participant is an Assignee, then removes once those Tasks are gone", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    await t.board.saveAvailability(roomId, jiyoung.sessionToken, [NINE]);
    const taskIds: string[] = [];
    for (const content of ["발표 자료", "회의록"]) {
      const created = await t.board.createTask(roomId, minsu.sessionToken, {
        content,
        assigneeId: jiyoung.participant.id,
      });
      if (!created.ok) throw new Error(JSON.stringify(created));
      taskIds.push(created.task.id);
    }

    expect(
      await t.board.removeParticipant(roomId, minsu.sessionToken, jiyoung.participant.id),
    ).toEqual({ ok: false, status: "has_tasks", taskCount: 2 });
    const unchanged = await t.board.getRoomView(roomId, jiyoung.sessionToken);
    expect(unchanged?.me).toEqual(jiyoung.participant);
    expect(unchanged?.participants).toHaveLength(2);
    expect(unchanged?.slotAvailability[0].participantIds).toEqual([jiyoung.participant.id]);
    expect(unchanged?.tasks).toHaveLength(2);

    for (const taskId of taskIds) await t.board.deleteTask(roomId, minsu.sessionToken, taskId);
    expect(
      await t.board.removeParticipant(roomId, minsu.sessionToken, jiyoung.participant.id),
    ).toEqual({ ok: true, removedSelf: false });
    expect((await t.board.getRoomView(roomId))?.participants).toEqual([minsu.participant]);
  });

  it("reports participant_not_found for a missing, already removed or other-room participant", async () => {
    const minsu = await enterOk("민수");
    const jiyoung = await enterOk("지영");
    const otherRoom = await newRoom();
    const stranger = await enterOk("외부인", "1234", otherRoom);
    await t.board.removeParticipant(roomId, minsu.sessionToken, jiyoung.participant.id);

    for (const target of [
      "not-a-uuid",
      "00000000-0000-4000-8000-000000000000",
      jiyoung.participant.id,
      stranger.participant.id,
    ]) {
      expect(await t.board.removeParticipant(roomId, minsu.sessionToken, target)).toEqual({
        ok: false,
        status: "participant_not_found",
      });
    }
    expect((await t.board.getRoomView(otherRoom))?.participants).toEqual([stranger.participant]);
  });

  it("rejects a Viewer (no token, forged token, or another room's session)", async () => {
    const minsu = await enterOk("민수");
    const otherRoom = await newRoom();
    const outsider = await enterOk("외부인", "1234", otherRoom);

    for (const token of [undefined, "forged.token", outsider.sessionToken]) {
      expect(await t.board.removeParticipant(roomId, token, minsu.participant.id)).toEqual({
        ok: false,
        status: "viewer",
      });
    }
    expect((await t.board.getRoomView(roomId))?.participants).toEqual([minsu.participant]);
  });

  it("reports a missing room", async () => {
    const minsu = await enterOk("민수");
    expect(
      await t.board.removeParticipant("ZZZZZZZZZZ", minsu.sessionToken, minsu.participant.id),
    ).toEqual({ ok: false, status: "room_not_found" });
  });
});
