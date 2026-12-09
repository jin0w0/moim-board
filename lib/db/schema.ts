import { date, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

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
