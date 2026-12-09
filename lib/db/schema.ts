import {
  date,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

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
