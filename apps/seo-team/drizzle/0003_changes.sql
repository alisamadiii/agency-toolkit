CREATE TABLE "change_reviews" (
	"client_id" uuid NOT NULL,
	"day" date NOT NULL,
	"summary" text NOT NULL,
	"seo_relevant" boolean NOT NULL,
	"areas" text[] DEFAULT '{}' NOT NULL,
	"watch" text,
	"reviewed_shas" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "change_reviews_client_id_day_pk" PRIMARY KEY("client_id","day")
);
--> statement-breakpoint
CREATE TABLE "commits" (
	"client_id" uuid NOT NULL,
	"sha" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"day" date NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"files" jsonb,
	CONSTRAINT "commits_client_id_sha_pk" PRIMARY KEY("client_id","sha")
);
--> statement-breakpoint
CREATE TABLE "github_repos" (
	"full_name" text PRIMARY KEY NOT NULL,
	"homepage" text,
	"default_branch" text,
	"private" boolean DEFAULT true NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_kind";--> statement-breakpoint
ALTER TABLE "change_reviews" ADD CONSTRAINT "change_reviews_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commits" ADD CONSTRAINT "commits_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "commits_client_id_day_idx" ON "commits" USING btree ("client_id","day");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_kind" CHECK ("jobs"."kind" in ('first_report','write_draft','change_draft','publish','discover','sync_changes'));