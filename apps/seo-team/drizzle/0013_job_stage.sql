ALTER TABLE "jobs" ADD COLUMN "stage" smallint;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_stage" CHECK ("jobs"."stage" between 0 and 2);