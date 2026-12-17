CREATE TABLE "blog_ideas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"week_of" date NOT NULL,
	"place" smallint NOT NULL,
	"title" text NOT NULL,
	"phrase" text NOT NULL,
	"monthly_searches" integer,
	"why" text NOT NULL,
	"points" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	CONSTRAINT "blog_ideas_client_id_week_of_place_key" UNIQUE("client_id","week_of","place"),
	CONSTRAINT "blog_ideas_status" CHECK ("blog_ideas"."status" in ('open','writing','written'))
);
--> statement-breakpoint
CREATE TABLE "client_logos" (
	"client_id" uuid PRIMARY KEY NOT NULL,
	"png" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"website" text NOT NULL,
	"gsc_property" text,
	"ga_property" text,
	"logo_path" text,
	"place_id" text,
	"lat" double precision,
	"lng" double precision,
	"repo" text,
	"industry" text,
	"first_report_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clients_website_unique" UNIQUE("website"),
	CONSTRAINT "clients_one_property" CHECK ("clients"."gsc_property" is not null or "clients"."ga_property" is not null)
);
--> statement-breakpoint
CREATE TABLE "drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"suggestion_id" uuid,
	"blog_idea_id" uuid,
	"made_by" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"page_url" text,
	"old_title" text,
	"old_text" text,
	"new_title" text,
	"new_text" text,
	"body_markdown" text,
	"status" text DEFAULT 'ready' NOT NULL,
	"change_request" text,
	"pull_request_url" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "drafts_suggestion_id_unique" UNIQUE("suggestion_id"),
	CONSTRAINT "drafts_blog_idea_id_unique" UNIQUE("blog_idea_id"),
	CONSTRAINT "drafts_made_by" CHECK ("drafts"."made_by" in ('penny','fixer')),
	CONSTRAINT "drafts_kind" CHECK ("drafts"."kind" in ('site_fix','title','page','blog_post')),
	CONSTRAINT "drafts_status" CHECK ("drafts"."status" in ('writing','ready','changing','publishing','published','discarded','failed')),
	CONSTRAINT "drafts_one_source" CHECK (num_nonnulls("drafts"."suggestion_id", "drafts"."blog_idea_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "ga_daily" (
	"client_id" uuid NOT NULL,
	"day" date NOT NULL,
	"visitors" integer NOT NULL,
	"leads" integer,
	CONSTRAINT "ga_daily_client_id_day_pk" PRIMARY KEY("client_id","day")
);
--> statement-breakpoint
CREATE TABLE "ga_sources" (
	"client_id" uuid NOT NULL,
	"range" text DEFAULT '7d' NOT NULL,
	"source" text NOT NULL,
	"visitors" integer NOT NULL,
	"last_day" date NOT NULL,
	CONSTRAINT "ga_sources_client_id_range_source_pk" PRIMARY KEY("client_id","range","source"),
	CONSTRAINT "ga_sources_range" CHECK ("ga_sources"."range" in ('7d','28d','3m'))
);
--> statement-breakpoint
CREATE TABLE "ga_totals" (
	"client_id" uuid NOT NULL,
	"range" text NOT NULL,
	"period" text NOT NULL,
	"visitors" integer NOT NULL,
	"leads" integer,
	"last_day" date,
	CONSTRAINT "ga_totals_client_id_range_period_pk" PRIMARY KEY("client_id","range","period"),
	CONSTRAINT "ga_totals_range" CHECK ("ga_totals"."range" in ('7d','28d','3m')),
	CONSTRAINT "ga_totals_period" CHECK ("ga_totals"."period" in ('now','before'))
);
--> statement-breakpoint
CREATE TABLE "google_sites" (
	"kind" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_sites_kind_id_pk" PRIMARY KEY("kind","id"),
	CONSTRAINT "google_sites_kind" CHECK ("google_sites"."kind" in ('gsc','ga'))
);
--> statement-breakpoint
CREATE TABLE "gsc_daily" (
	"client_id" uuid NOT NULL,
	"day" date NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" real NOT NULL,
	CONSTRAINT "gsc_daily_client_id_day_pk" PRIMARY KEY("client_id","day")
);
--> statement-breakpoint
CREATE TABLE "gsc_rows" (
	"client_id" uuid NOT NULL,
	"range" text NOT NULL,
	"period" text NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" real NOT NULL,
	"last_day" date NOT NULL,
	CONSTRAINT "gsc_rows_client_id_range_period_kind_key_pk" PRIMARY KEY("client_id","range","period","kind","key"),
	CONSTRAINT "gsc_rows_range" CHECK ("gsc_rows"."range" in ('7d','28d','3m')),
	CONSTRAINT "gsc_rows_period" CHECK ("gsc_rows"."period" in ('now','before')),
	CONSTRAINT "gsc_rows_kind" CHECK ("gsc_rows"."kind" in ('query','page','country','device','appearance'))
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "jobs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"tries" smallint DEFAULT 0 NOT NULL,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_kind" CHECK ("jobs"."kind" in ('first_report','write_draft','change_draft','publish','discover')),
	CONSTRAINT "jobs_status" CHECK ("jobs"."status" in ('waiting','running','done','failed'))
);
--> statement-breakpoint
CREATE TABLE "keywords" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"phrase" text NOT NULL,
	"monthly_searches" integer,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "keywords_client_id_phrase_key" UNIQUE("client_id","phrase")
);
--> statement-breakpoint
CREATE TABLE "rank_points" (
	"keyword_id" uuid NOT NULL,
	"checked_on" date NOT NULL,
	"x" smallint NOT NULL,
	"y" smallint NOT NULL,
	"rank" smallint NOT NULL,
	CONSTRAINT "rank_points_keyword_id_checked_on_x_y_pk" PRIMARY KEY("keyword_id","checked_on","x","y"),
	CONSTRAINT "rank_points_x" CHECK ("rank_points"."x" between -2 and 2),
	CONSTRAINT "rank_points_y" CHECK ("rank_points"."y" between -2 and 2),
	CONSTRAINT "rank_points_rank" CHECK ("rank_points"."rank" between 1 and 21)
);
--> statement-breakpoint
CREATE TABLE "rank_rivals" (
	"keyword_id" uuid NOT NULL,
	"checked_on" date NOT NULL,
	"place_id" text NOT NULL,
	"name" text NOT NULL,
	"average_rank" real NOT NULL,
	"reviews" integer,
	CONSTRAINT "rank_rivals_keyword_id_checked_on_place_id_pk" PRIMARY KEY("keyword_id","checked_on","place_id")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"job" text NOT NULL,
	"client_id" uuid,
	"for_day" date NOT NULL,
	"ok" boolean,
	"error" text,
	"summary" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "runs_job_client_id_for_day_key" UNIQUE NULLS NOT DISTINCT("job","client_id","for_day"),
	CONSTRAINT "runs_job" CHECK ("runs"."job" in ('collect','daily','local','blogs','send'))
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"only_row" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"report_time" time DEFAULT '07:00' NOT NULL,
	"time_zone" text DEFAULT 'America/New_York' NOT NULL,
	"to_discord" boolean DEFAULT true NOT NULL,
	"to_email" boolean DEFAULT false NOT NULL,
	"email" text,
	"local_weekday" smallint DEFAULT 1 NOT NULL,
	"weekly_blogs" boolean DEFAULT true NOT NULL,
	"password_hash" text NOT NULL,
	"owner_name" text DEFAULT 'Ali' NOT NULL,
	CONSTRAINT "settings_only_row" CHECK ("settings"."only_row"),
	CONSTRAINT "settings_local_weekday" CHECK ("settings"."local_weekday" between 1 and 7)
);
--> statement-breakpoint
CREATE TABLE "sign_in_attempts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sign_in_attempts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"ok" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_checks" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "site_checks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"client_id" uuid NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hidden_pages" jsonb DEFAULT '[]' NOT NULL,
	"broken_links" jsonb DEFAULT '[]' NOT NULL,
	"phone_load_seconds" real,
	"sitemap_ok" boolean
);
--> statement-breakpoint
CREATE TABLE "suggestions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"found_by" text NOT NULL,
	"written_by" text,
	"priority" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"why" text NOT NULL,
	"before_text" text,
	"after_text" text,
	"page_url" text,
	"status" text DEFAULT 'open' NOT NULL,
	"ask_again_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone,
	CONSTRAINT "suggestions_client_id_fingerprint_key" UNIQUE("client_id","fingerprint"),
	CONSTRAINT "suggestions_found_by" CHECK ("suggestions"."found_by" in ('scout','pulse','atlas','fixer')),
	CONSTRAINT "suggestions_written_by" CHECK ("suggestions"."written_by" in ('penny','fixer')),
	CONSTRAINT "suggestions_priority" CHECK ("suggestions"."priority" in ('fix_now','quick_win','when_you_have_time')),
	CONSTRAINT "suggestions_kind" CHECK ("suggestions"."kind" in ('title','new_page','page_edit','site_fix','profile','other')),
	CONSTRAINT "suggestions_status" CHECK ("suggestions"."status" in ('open','approved','skipped','done'))
);
--> statement-breakpoint
ALTER TABLE "blog_ideas" ADD CONSTRAINT "blog_ideas_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_logos" ADD CONSTRAINT "client_logos_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_suggestion_id_suggestions_id_fk" FOREIGN KEY ("suggestion_id") REFERENCES "public"."suggestions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_blog_idea_id_blog_ideas_id_fk" FOREIGN KEY ("blog_idea_id") REFERENCES "public"."blog_ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga_daily" ADD CONSTRAINT "ga_daily_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga_sources" ADD CONSTRAINT "ga_sources_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ga_totals" ADD CONSTRAINT "ga_totals_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gsc_daily" ADD CONSTRAINT "gsc_daily_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gsc_rows" ADD CONSTRAINT "gsc_rows_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keywords" ADD CONSTRAINT "keywords_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_points" ADD CONSTRAINT "rank_points_keyword_id_keywords_id_fk" FOREIGN KEY ("keyword_id") REFERENCES "public"."keywords"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_rivals" ADD CONSTRAINT "rank_rivals_keyword_id_keywords_id_fk" FOREIGN KEY ("keyword_id") REFERENCES "public"."keywords"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_checks" ADD CONSTRAINT "site_checks_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "jobs_status_run_after_idx" ON "jobs" USING btree ("status","run_after");--> statement-breakpoint
CREATE INDEX "sign_in_attempts_at_idx" ON "sign_in_attempts" USING btree ("at");--> statement-breakpoint
CREATE INDEX "site_checks_client_id_checked_at_idx" ON "site_checks" USING btree ("client_id","checked_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "suggestions_client_id_status_idx" ON "suggestions" USING btree ("client_id","status");