CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"room_id" text NOT NULL,
	"content" text NOT NULL,
	"assignee_id" uuid NOT NULL,
	"due_date" date,
	"status" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_participants_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."participants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tasks_room_created_idx" ON "tasks" USING btree ("room_id","created_at");