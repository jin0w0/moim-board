import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "@/lib/db/schema";
import { createMoimBoard, type MoimBoard } from "@/lib/moim";

/**
 * The production MoimBoard: Neon over WebSocket (`neon-serverless` Pool), so
 * `db.transaction` has the same interactive semantics as PGlite in tests.
 * Created lazily so `next build` works without DATABASE_URL.
 */
let board: MoimBoard | undefined;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function getMoimBoard(): MoimBoard {
  if (!board) {
    const pool = new Pool({ connectionString: requireEnv("DATABASE_URL") });
    board = createMoimBoard({
      db: drizzle({ client: pool, schema }),
      clock: () => new Date(),
      sessionSecret: requireEnv("SESSION_SECRET"),
    });
  }
  return board;
}
