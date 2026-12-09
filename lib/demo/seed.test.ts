import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeBoard } from "@/test/harness";
import { seedDemoRoom } from "./seed";

let t: Awaited<ReturnType<typeof makeBoard>>;

beforeEach(async () => {
  // 2026-03-02 10:00 KST.
  t = await makeBoard();
});
afterEach(async () => {
  await t.close();
});

describe("seedDemoRoom", () => {
  it("creates a demo room filled with participants, availability and tasks", async () => {
    const seeded = await seedDemoRoom(t.board, t.clock.now);

    expect(seeded.path).toBe(`/room/${seeded.roomId}`);
    const view = await t.board.getRoomView(seeded.roomId);
    if (!view) throw new Error("room not found");

    expect(view.room.candidateDates).toEqual([
      "2026-03-02",
      "2026-03-03",
      "2026-03-04",
      "2026-03-05",
      "2026-03-06",
    ]);
    expect(view.room.startMinute).toBe(10 * 60);
    expect(view.room.endMinute).toBe(22 * 60);

    expect(view.participants.length).toBeGreaterThanOrEqual(4);
    expect(view.participants.length).toBeLessThanOrEqual(5);
    // The fixed test clock ties entry times, so compare without order.
    expect(seeded.participants.map((p) => p.nickname).sort()).toEqual(
      view.participants.map((p) => p.nickname).sort(),
    );

    expect(view.bestWindows).toHaveLength(3);
    expect(view.bestWindows[0].availableCount).toBeGreaterThanOrEqual(3);

    expect(view.tasks.length).toBeGreaterThanOrEqual(4);
    expect(view.tasks.length).toBeLessThanOrEqual(6);
    const statuses = new Set(view.tasks.map((task) => task.status));
    expect(statuses).toEqual(new Set(["todo", "doing", "done"]));
    const overdue = view.tasks.filter((task) => task.overdue);
    expect(overdue).toHaveLength(1);
    expect(overdue[0].status).not.toBe("done");
  });

  it("gives each demo participant a random 4-digit PIN that lets them enter", async () => {
    const seeded = await seedDemoRoom(t.board, t.clock.now);

    for (const { nickname, pin } of seeded.participants) {
      expect(pin).toMatch(/^\d{4}$/);
      const entry = await t.board.enter(seeded.roomId, { nickname, pin });
      expect(entry).toMatchObject({ ok: true, status: "entered" });
    }
  });

  it("creates a new room on every run", async () => {
    const first = await seedDemoRoom(t.board, t.clock.now);
    const second = await seedDemoRoom(t.board, t.clock.now);

    expect(second.roomId).not.toBe(first.roomId);
  });
});
