/**
 * MoimBoard application module: the only entry point for pages, route
 * handlers and scripts. Every use case is a public function of the object
 * `createMoimBoard` returns; DB, clock and session secret are injected.
 *
 * To add a use case: implement `fn(deps, ...args)` in the area file
 * (rooms.ts, participants.ts, ...), then expose it below.
 */
import type { Deps } from "./context";
import { checkSession, enter } from "./participants";
import { createRoom, getRoomView } from "./rooms";

export type { Clock, Deps } from "./context";
export type { EntryResult, Participant } from "./participants";
export type { CreateRoomResult, Room, RoomView } from "./rooms";

export function createMoimBoard(deps: Deps) {
  return {
    createRoom: (input: unknown) => createRoom(deps, input),
    /** `sessionToken` omitted (or invalid) means the caller is a Viewer. */
    getRoomView: (roomId: string, sessionToken?: string) =>
      getRoomView(deps, roomId, sessionToken),
    enter: (roomId: string, input: unknown) => enter(deps, roomId, input),
    /** The Participant for this session in this room, or `null` (Viewer). */
    checkSession: (roomId: string, sessionToken: string | undefined) =>
      checkSession(deps, roomId, sessionToken),
  };
}

export type MoimBoard = ReturnType<typeof createMoimBoard>;
