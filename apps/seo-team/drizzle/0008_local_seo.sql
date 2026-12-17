CREATE TABLE "client_details" (
	"client_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"website" text,
	"category" text,
	"place" text,
	"hours" text,
	"short_text" text,
	"description" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"site" text NOT NULL,
	"url" text,
	"status" text DEFAULT 'todo' NOT NULL,
	"says" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sent_on" date,
	"read_on" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"needs_push" boolean DEFAULT false NOT NULL,
	CONSTRAINT "listings_client_id_site_key" UNIQUE("client_id","site"),
	CONSTRAINT "listings_status" CHECK ("listings"."status" in ('todo','sent','live'))
);
--> statement-breakpoint
CREATE TABLE "local_steps" (
	"client_id" uuid NOT NULL,
	"step_id" text NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"note" text,
	"for_month" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"needs_push" boolean DEFAULT false NOT NULL,
	CONSTRAINT "local_steps_client_id_step_id_for_month_key" UNIQUE NULLS NOT DISTINCT("client_id","step_id","for_month")
);
--> statement-breakpoint
CREATE TABLE "profile_state" (
	"client_id" uuid PRIMARY KEY NOT NULL,
	"rating" numeric(2, 1),
	"reviews" integer,
	"unanswered" integer,
	"photos" integer,
	"views" integer[],
	"calls" integer[],
	"site_clicks" integer[],
	"last_day" date,
	"snapshot" jsonb,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "google_sites" DROP CONSTRAINT "google_sites_kind";--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_kind";--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_job";--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "hub_project_id" text;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "gbp_location" text;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "gbp_account" text;--> statement-breakpoint
ALTER TABLE "google_sites" ADD COLUMN "detail" text;--> statement-breakpoint
ALTER TABLE "site_checks" ADD COLUMN "local" jsonb;--> statement-breakpoint
ALTER TABLE "client_details" ADD CONSTRAINT "client_details_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_steps" ADD CONSTRAINT "local_steps_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_state" ADD CONSTRAINT "profile_state_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_sites" ADD CONSTRAINT "google_sites_kind" CHECK ("google_sites"."kind" in ('gsc','ga','gbp'));--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_kind" CHECK ("jobs"."kind" in ('first_report','write_draft','change_draft','publish','discover','sync_changes','submit_sitemap','hub_push','profile','run_now'));--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_job" CHECK ("runs"."job" in ('collect','profile','hub_sync','daily','local','blogs','send'));