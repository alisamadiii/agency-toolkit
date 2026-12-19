CREATE TABLE "log_entries" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "log_entries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"client_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"agent" text,
	"title" text NOT NULL,
	"sub" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"raw" jsonb,
	"run_id" bigint,
	CONSTRAINT "log_entries_kind" CHECK ("log_entries"."kind" in ('ok','warn','note','you')),
	CONSTRAINT "log_entries_agent" CHECK ("log_entries"."agent" in ('sunny','scout','pulse','atlas','penny','fixer'))
);
--> statement-breakpoint
ALTER TABLE "log_entries" ADD CONSTRAINT "log_entries_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_entries" ADD CONSTRAINT "log_entries_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "log_entries_client_id_at_idx" ON "log_entries" USING btree ("client_id","at" DESC NULLS LAST);