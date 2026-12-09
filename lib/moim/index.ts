/**
 * MoimBoard application module: the only entry point for pages, route
 * handlers and scripts. Every use case is a public function of the object
 * `createMoimBoard` returns; DB, clock and session secret are injected.
 *
 * To add a use case: implement `fn(deps, ...args)` in the area file
 * (rooms.ts, participants.ts, ...), then expose it below.
 */
import { saveAvailability } from "./availability";
import type { Deps } from "./context";
import { checkSession, enter } from "./participants";
import { createRoom, getRoomView, renameRoom } from "./rooms";
import { createTask, deleteTask, setTaskStatus } from "./tasks";

export type { SaveAvailabilityResult } from "./availability";
export type { BestWindow } from "./best-windows";
export type { Clock, Deps } from "./context";
export type { EntryResult, Participant } from "./participants";
export type { CreateRoomResult, RenameRoomResult, Room, RoomView } from "./rooms";
export type { SlotAvailability } from "./slot-availability";
export type { Slot } from "./slots";
export type { CreateTaskResult, DeleteTaskResult, SetTaskStatusResult, Task } from "./tasks";
export type { TaskStatus } from "./task-status";

export function createMoimBoard(deps: Deps) {
  return {
    createRoom: (input: unknown) => createRoom(deps, input),
    /** `sessionToken` omitted (or invalid) means the caller is a Viewer. */
    getRoomView: (roomId: string, sessionToken?: string) =>
      getRoomView(deps, roomId, sessionToken),
    /** Participants only; title trimmed, 1~50 chars; last write wins. */
    renameRoom: (roomId: string, sessionToken: string | undefined, title: unknown) =>
      renameRoom(deps, roomId, sessionToken, title),
    enter: (roomId: string, input: unknown) => enter(deps, roomId, input),
    /** The Participant for this session in this room, or `null` (Viewer). */
    checkSession: (roomId: string, sessionToken: string | undefined) =>
      checkSession(deps, roomId, sessionToken),
    /**
     * Replaces the session Participant's whole Availability with `slots`
     * (`{ date, startMinute }[]`). Rejects Viewers and any out-of-room Slot.
     */
    saveAvailability: (roomId: string, sessionToken: string | undefined, slots: unknown) =>
      saveAvailability(deps, roomId, sessionToken, slots),
    /** Participants only; input { content, assigneeId, dueDate? }. */
    createTask: (roomId: string, sessionToken: string | undefined, input: unknown) =>
      createTask(deps, roomId, sessionToken, input),
    /** Participants only; writes the target status as-is (last write wins). */
    setTaskStatus: (
      roomId: string,
      sessionToken: string | undefined,
      taskId: string,
      status: unknown,
    ) => setTaskStatus(deps, roomId, sessionToken, taskId, status),
    /** Participants only; any Task of the room. */
    deleteTask: (roomId: string, sessionToken: string | undefined, taskId: string) =>
      deleteTask(deps, roomId, sessionToken, taskId),
  };
}

export type MoimBoard = ReturnType<typeof createMoimBoard>;
