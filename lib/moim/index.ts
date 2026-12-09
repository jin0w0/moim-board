/**
 * MoimBoard application module: the only entry point for pages, route
 * handlers and scripts. Every use case is a public function of the object
 * `createMoimBoard` returns; DB, clock and session secret are injected.
 *
 * To add a use case: implement `fn(deps, ...args)` in the area file
 * (rooms.ts, participants.ts, ...), then expose it below.
 */
import type { Deps } from "./context";
import { createRoom, getRoomView } from "./rooms";

export type { Clock, Deps } from "./context";
export type { CreateRoomResult, Room, RoomView } from "./rooms";

export function createMoimBoard(deps: Deps) {
  return {
    createRoom: (input: unknown) => createRoom(deps, input),
    getRoomView: (roomId: string) => getRoomView(deps, roomId),
  };
}

export type MoimBoard = ReturnType<typeof createMoimBoard>;
