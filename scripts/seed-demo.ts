/**
 * Creates a new filled demo room in DATABASE_URL through the MoimBoard's
 * public functions, with the real clock. Run: `npm run seed:demo` (reads
 * .env.local). Demo PINs are random and only printed.
 */
import { seedDemoRoom } from "@/lib/demo/seed";
import { createProductionBoardFromEnv } from "@/lib/server/production-board";

async function main() {
  const { board, clock, close } = createProductionBoardFromEnv();
  try {
    const seeded = await seedDemoRoom(board, clock);

    console.log("Demo participants (nickname / PIN):");
    for (const { nickname, pin } of seeded.participants) {
      console.log(`  ${nickname} / ${pin}`);
    }
    console.log(`Demo room: ${seeded.path}`);
  } finally {
    await close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
