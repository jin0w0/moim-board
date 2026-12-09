CREATE TABLE "availabilities" (
	"participant_id" uuid NOT NULL,
	"date" date NOT NULL,
	"start_minute" integer NOT NULL,
	CONSTRAINT "availabilities_participant_id_date_start_minute_pk" PRIMARY KEY("participant_id","date","start_minute")
);
--> statement-breakpoint
ALTER TABLE "availabilities" ADD CONSTRAINT "availabilities_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE no action ON UPDATE no action;