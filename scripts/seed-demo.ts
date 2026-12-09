/**
 * Creates a new filled demo room in DATABASE_URL through the MoimBoard's
 * public functions, with the real clock. Run: `npm run seed:demo` (reads
 * .env.local). Demo PINs are random and only printed.
 *
 * Builds the board like `lib/server/board.ts`, which cannot be imported
 * outside Next.js because of `server-only`.
 */
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "@/lib/db/schema";
import { seedDemoRoom } from "@/lib/demo/seed";
import { createMoimBoard } from "@/lib/moim";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

async function main() {
  const pool = new Pool({ connectionString: requireEnv("DATABASE_URL") });
  try {
    const board = createMoimBoard({
      db: drizzle({ client: pool, schema }),
      clock: () => new Date(),
      sessionSecret: requireEnv("SESSION_SECRET"),
    });
    const seeded = await seedDemoRoom(board, () => new Date());

    console.log("Demo participants (nickname / PIN):");
    for (const { nickname, pin } of seeded.participants) {
      console.log(`  ${nickname} / ${pin}`);
    }
    console.log(`Demo room: ${seeded.path}`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
