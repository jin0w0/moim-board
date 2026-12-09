import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/lib/db/schema";
import { createMoimBoard } from "@/lib/moim";

const MIGRATIONS = path.resolve(__dirname, "../drizzle");

/** A clock fixed at `start` that tests can move forward. */
export function fixedClock(start: string) {
  let current = new Date(start);
  return {
    now: () => new Date(current),
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
  };
}

/**
 * A MoimBoard on a fresh in-memory PGlite with all migrations applied.
 * Default clock: 2026-03-02 10:00 KST (a Monday).
 */
export async function makeBoard(start = "2026-03-02T10:00:00+09:00") {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  const clock = fixedClock(start);
  const board = createMoimBoard({
    db,
    clock: clock.now,
    sessionSecret: "test-session-secret",
  });
  return { board, clock, close: () => client.close() };
}
