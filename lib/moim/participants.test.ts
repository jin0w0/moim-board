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

/** Enters and returns the session token, failing the test otherwise. */
async function enterOk(nickname: string, pin: string, room = roomId) {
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

describe("enter", () => {
  it("creates a new participant for an unused nickname", async () => {
    const result = await t.board.enter(roomId, { nickname: "민수", pin: "1234" });
    expect(result).toEqual({
      ok: true,
      status: "created",
      participant: { id: expect.any(String), nickname: "민수" },
      sessionToken: expect.any(String),
    });

    const view = await t.board.getRoomView(roomId, result.ok ? result.sessionToken : undefined);
    expect(view?.participants).toEqual([{ id: expect.any(String), nickname: "민수" }]);
    expect(view?.me).toEqual({ id: expect.any(String), nickname: "민수" });
  });

  it("re-enters as the same participant with the same nickname and PIN", async () => {
    const first = await enterOk("민수", "1234");
    const again = await t.board.enter(roomId, { nickname: "민수", pin: "1234" });
    expect(again).toEqual({
      ok: true,
      status: "entered",
      participant: first.participant,
      sessionToken: expect.any(String),
    });
    const view = await t.board.getRoomView(roomId);
    expect(view?.participants).toEqual([first.participant]);
  });

  it("rejects an existing nickname with a different PIN", async () => {
    await enterOk("민수", "1234");
    const result = await t.board.enter(roomId, { nickname: "민수", pin: "4321" });
    expect(result).toMatchObject({ ok: false, status: "wrong_pin" });
    expect(result).not.toHaveProperty("sessionToken");
    expect((await t.board.getRoomView(roomId))?.participants).toHaveLength(1);
  });

  it("ignores spaces around the nickname", async () => {
    const first = await enterOk("민수", "1234");
    const padded = await t.board.enter(roomId, { nickname: "  민수 ", pin: "1234" });
    expect(padded).toMatchObject({ ok: true, status: "entered", participant: first.participant });
    expect(padded.ok && padded.participant.nickname).toBe("민수");
  });

  it("treats nicknames that differ only in case as different participants", async () => {
    const upper = await enterOk("Minsu", "1234");
    t.clock.advance(1000);
    const lower = await t.board.enter(roomId, { nickname: "minsu", pin: "9999" });
    expect(lower).toMatchObject({ ok: true, status: "created" });
    expect(lower.ok && lower.participant.id).not.toBe(upper.participant.id);
    const view = await t.board.getRoomView(roomId);
    expect(view?.participants.map((p) => p.nickname)).toEqual(["Minsu", "minsu"]);
  });

  it("keeps nicknames separate per room", async () => {
    const otherRoom = await newRoom();
    await enterOk("민수", "1234");
    const elsewhere = await t.board.enter(otherRoom, { nickname: "민수", pin: "0000" });
    expect(elsewhere).toMatchObject({ ok: true, status: "created" });
  });

  it("lists participants in entry order", async () => {
    await enterOk("지연", "1111");
    t.clock.advance(1000);
    await enterOk("민수", "2222");
    t.clock.advance(1000);
    await enterOk("가람", "3333");
    const view = await t.board.getRoomView(roomId);
    expect(view?.participants.map((p) => p.nickname)).toEqual(["지연", "민수", "가람"]);
  });

  describe("validation", () => {
    it.each([
      ["empty", ""],
      ["only spaces", "   "],
      ["13 characters", "가".repeat(13)],
      ["missing", undefined],
    ])("rejects a nickname that is %s", async (_, nickname) => {
      const result = await t.board.enter(roomId, { nickname, pin: "1234" });
      expect(result).toEqual({
        ok: false,
        status: "invalid",
        errors: { nickname: expect.any(String) },
      });
    });

    it("accepts 12 characters, counting around the trimmed spaces", async () => {
      const result = await t.board.enter(roomId, {
        nickname: ` ${"가".repeat(12)} `,
        pin: "1234",
      });
      expect(result.ok).toBe(true);
    });

    it.each([
      ["3 digits", "123"],
      ["5 digits", "12345"],
      ["letters", "12a4"],
      ["full-width digits", "１２３４"],
      ["a number, not a string", 1234],
      ["missing", undefined],
    ])("rejects a PIN with %s", async (_, pin) => {
      const result = await t.board.enter(roomId, { nickname: "민수", pin });
      expect(result).toEqual({ ok: false, status: "invalid", errors: { pin: expect.any(String) } });
    });

    it("reports both fields at once and creates nothing", async () => {
      const result = await t.board.enter(roomId, { nickname: "", pin: "" });
      expect(result).toEqual({
        ok: false,
        status: "invalid",
        errors: { nickname: expect.any(String), pin: expect.any(String) },
      });
      expect((await t.board.getRoomView(roomId))?.participants).toEqual([]);
    });
  });

  it("reports a room that does not exist", async () => {
    expect(await t.board.enter("abcdefghij", { nickname: "민수", pin: "1234" })).toEqual({
      ok: false,
      status: "room_not_found",
    });
  });

  it("never puts the PIN hash in a response", async () => {
    const created = await enterOk("민수", "1234");
    const entered = await enterOk("민수", "1234");
    const wrong = await t.board.enter(roomId, { nickname: "민수", pin: "0000" });
    const view = await t.board.getRoomView(roomId, created.sessionToken);
    const session = await t.board.checkSession(roomId, created.sessionToken);
    for (const response of [created, entered, wrong, view, session]) {
      const json = JSON.stringify(response);
      expect(json).not.toMatch(/scrypt|pinHash|pin_hash|"pin"/);
    }
  });
});

describe("session", () => {
  it("shows a Viewer without a session token", async () => {
    await enterOk("민수", "1234");
    const view = await t.board.getRoomView(roomId);
    expect(view?.me).toBeNull();
    expect(view?.participants).toHaveLength(1);
    expect(await t.board.checkSession(roomId, undefined)).toBeNull();
  });

  it("recognizes the participant a token was issued to", async () => {
    const { participant, sessionToken } = await enterOk("민수", "1234");
    expect(await t.board.checkSession(roomId, sessionToken)).toEqual(participant);
  });

  it("keeps recognizing the session after a later entry with the wrong PIN", async () => {
    const { participant, sessionToken } = await enterOk("민수", "1234");
    await t.board.enter(roomId, { nickname: "민수", pin: "0000" });
    expect(await t.board.checkSession(roomId, sessionToken)).toEqual(participant);
  });

  it("treats a forged token as a Viewer", async () => {
    const { participant, sessionToken } = await enterOk("민수", "1234");
    const [, signature] = sessionToken.split(".");
    const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
    const tampered = `${participant.id}.${flipped}`;
    for (const token of [
      tampered,
      `${participant.id}.`,
      participant.id,
      `${crypto.randomUUID()}.${signature}`,
      "garbage",
      "",
    ]) {
      expect(await t.board.checkSession(roomId, token)).toBeNull();
      expect((await t.board.getRoomView(roomId, token))?.me).toBeNull();
    }
  });

  it("treats a token signed with another secret as a Viewer", async () => {
    const { participant } = await enterOk("민수", "1234");
    const { createHmac } = await import("node:crypto");
    const signature = createHmac("sha256", "another-secret")
      .update(participant.id)
      .digest("base64url");
    expect(await t.board.checkSession(roomId, `${participant.id}.${signature}`)).toBeNull();
  });

  it("treats a token from another room as a Viewer", async () => {
    const otherRoom = await newRoom();
    const { sessionToken } = await enterOk("민수", "1234", otherRoom);
    expect(await t.board.checkSession(roomId, sessionToken)).toBeNull();
    expect((await t.board.getRoomView(roomId, sessionToken))?.me).toBeNull();
  });

  it("treats a token for a participant that does not exist as a Viewer", async () => {
    const { sessionToken } = await enterOk("민수", "1234");
    const fresh = await makeBoard(); // same secret, empty database
    try {
      const freshRoom = await fresh.board.createRoom({
        title: "다른 방",
        candidateDates: ["2026-03-03"],
        startMinute: 540,
        endMinute: 1080,
      });
      if (!freshRoom.ok) throw new Error("expected a room");
      expect(await fresh.board.checkSession(freshRoom.roomId, sessionToken)).toBeNull();
    } finally {
      await fresh.close();
    }
  });
});
