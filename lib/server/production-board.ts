/**
 * Production wiring of the MoimBoard: Neon over WebSocket (`neon-serverless`
 * Pool), so `db.transaction` has the same interactive semantics as PGlite in
 * tests, and the real clock. Not `server-only`, so scripts outside Next.js
 * (`scripts/seed-demo.ts`) can use it; app code goes through `getMoimBoard()`.
 */
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "@/lib/db/schema";
import { createMoimBoard, type Clock, type MoimBoard } from "@/lib/moim";

export type ProductionBoard = {
  board: MoimBoard;
  clock: Clock;
  /** Closes the database pool (scripts call this when done). */
  close: () => Promise<void>;
};

export function createProductionBoard(env: {
  databaseUrl: string;
  sessionSecret: string;
}): ProductionBoard {
  const pool = new Pool({ connectionString: env.databaseUrl });
  const clock: Clock = () => new Date();
  const board = createMoimBoard({
    db: drizzle({ client: pool, schema }),
    clock,
    sessionSecret: env.sessionSecret,
  });
  return { board, clock, close: () => pool.end() };
}

/** Builds the production board from DATABASE_URL and SESSION_SECRET. */
export function createProductionBoardFromEnv(): ProductionBoard {
  return createProductionBoard({
    databaseUrl: requireEnv("DATABASE_URL"),
    sessionSecret: requireEnv("SESSION_SECRET"),
  });
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}
