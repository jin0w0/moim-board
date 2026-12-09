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
import { checkSession, enter, removeParticipant } from "./participants";
import {
  addCandidateDate,
  createRoom,
  getRoomView,
  removeCandidateDate,
  renameRoom,
} from "./rooms";
import { createTask, deleteTask, setTaskStatus } from "./tasks";

export type { SaveAvailabilityResult } from "./availability";
export type { BestWindow } from "./best-windows";
export type { Clock, Deps } from "./context";
export type { EntryResult, Participant, RemoveParticipantResult } from "./participants";
export type {
  AddCandidateDateResult,
  CreateRoomResult,
  RemoveCandidateDateResult,
  RenameRoomResult,
  Room,
  RoomView,
} from "./rooms";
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
    /**
     * Participants only; adds one "YYYY-MM-DD" date (today KST or later) to
     * the room, up to 7. An existing date succeeds unchanged.
     */
    addCandidateDate: (roomId: string, sessionToken: string | undefined, date: unknown) =>
      addCandidateDate(deps, roomId, sessionToken, date),
    /**
     * Participants only; removes one "YYYY-MM-DD" date (past ones too) and
     * every Participant's Slots on it. A missing date succeeds unchanged;
     * the room's only date is refused (`last_date`).
     */
    removeCandidateDate: (roomId: string, sessionToken: string | undefined, date: unknown) =>
      removeCandidateDate(deps, roomId, sessionToken, date),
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
    /**
     * Participants only; removes any Participant of the room (themself
     * included) with their Availability. Refused while they are an Assignee.
     */
    removeParticipant: (
      roomId: string,
      sessionToken: string | undefined,
      participantId: string,
    ) => removeParticipant(deps, roomId, sessionToken, participantId),
  };
}

export type MoimBoard = ReturnType<typeof createMoimBoard>;
