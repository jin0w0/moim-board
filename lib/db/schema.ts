import {
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { TASK_STATUSES } from "../moim/validation";

/**
 * Drizzle schema: the single source for migrations (`npm run db:generate`).
 * Dates are KST calendar dates kept as "YYYY-MM-DD" strings; times of day are
 * minutes since midnight KST. Timestamps are written from the injected clock.
 */
export const rooms = pgTable("rooms", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  candidateDates: date("candidate_dates", { mode: "string" }).array().notNull(),
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
});

/**
 * A Participant is unique by (room, nickname). The nickname is stored trimmed
 * and compared case-sensitively. `pinHash` never leaves the application
 * module. `failedAttempts` / `lockedUntil` back the entry lockout (ticket 04).
 */
export const participants = pgTable(
  "participants",
  {
    id: uuid("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id),
    nickname: text("nickname").notNull(),
    pinHash: text("pin_hash").notNull(),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (t) => [unique("participants_room_nickname_unique").on(t.roomId, t.nickname)],
);

/**
 * A Participant's Availability: one row per Slot they marked, keyed by
 * (participant, date, start minute). Saving replaces all of a Participant's rows.
 */
export const availabilities = pgTable(
  "availabilities",
  {
    participantId: uuid("participant_id")
      .notNull()
      .references(() => participants.id),
    date: date("date", { mode: "string" }).notNull(),
    startMinute: integer("start_minute").notNull(),
  },
  (t) => [primaryKey({ columns: [t.participantId, t.date, t.startMinute] })],
);

/**
 * A Task belongs to a room and has exactly one Assignee, a Participant of the
 * same room (checked by the application module). `dueDate` is an optional KST
 * date.
 */
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id),
    content: text("content").notNull(),
    assigneeId: uuid("assignee_id")
      .notNull()
      .references(() => participants.id),
    dueDate: date("due_date", { mode: "string" }),
    status: text("status", { enum: TASK_STATUSES }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (t) => [index("tasks_room_created_idx").on(t.roomId, t.createdAt)],
);
