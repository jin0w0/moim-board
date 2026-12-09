import "server-only";
import type { MoimBoard } from "@/lib/moim";
import { createProductionBoardFromEnv } from "./production-board";

/**
 * The production MoimBoard for pages and route handlers. Created lazily so
 * `next build` works without DATABASE_URL.
 */
let board: MoimBoard | undefined;

export function getMoimBoard(): MoimBoard {
  board ??= createProductionBoardFromEnv().board;
  return board;
}
