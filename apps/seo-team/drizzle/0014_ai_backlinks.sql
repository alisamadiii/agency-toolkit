CREATE TABLE "ai_checks" (
	"question_id" bigint NOT NULL,
	"engine" text NOT NULL,
	"checked_on" date NOT NULL,
	"result" text NOT NULL,
	"cited_urls" text[] DEFAULT '{}' NOT NULL,
	"competitors" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "ai_checks_question_id_engine_checked_on_pk" PRIMARY KEY("question_id","engine","checked_on"),
	CONSTRAINT "ai_checks_engine" CHECK ("ai_checks"."engine" in ('google_ai','chatgpt')),
	CONSTRAINT "ai_checks_result" CHECK ("ai_checks"."result" in ('linked','mentioned','no'))
);
--> statement-breakpoint
CREATE TABLE "ai_questions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ai_questions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"client_id" uuid NOT NULL,
	"question" text NOT NULL,
	"approved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_questions_client_id_question_key" UNIQUE("client_id","question"),
	CONSTRAINT "ai_questions_question" CHECK (length("ai_questions"."question") between 5 and 200)
);
--> statement-breakpoint
CREATE TABLE "backlink_changes" (
	"client_id" uuid NOT NULL,
	"site" text NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"counts" boolean NOT NULL,
	"seen_on" date NOT NULL,
	CONSTRAINT "backlink_changes_client_id_site_kind_seen_on_pk" PRIMARY KEY("client_id","site","kind","seen_on"),
	CONSTRAINT "backlink_changes_kind" CHECK ("backlink_changes"."kind" in ('new','lost'))
);
--> statement-breakpoint
CREATE TABLE "backlink_checks" (
	"client_id" uuid NOT NULL,
	"checked_on" date NOT NULL,
	"sites" integer NOT NULL,
	"links" integer NOT NULL,
	"top" jsonb DEFAULT '[]' NOT NULL,
	"dead_targets" jsonb DEFAULT '[]' NOT NULL,
	CONSTRAINT "backlink_checks_client_id_checked_on_pk" PRIMARY KEY("client_id","checked_on")
);
--> statement-breakpoint
CREATE TABLE "paid_calls" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "paid_calls_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"client_id" uuid,
	"task" text NOT NULL,
	"cost" numeric(10, 5) NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_kind";--> statement-breakpoint
ALTER TABLE "site_checks" ADD COLUMN "ai_ready" jsonb;--> statement-breakpoint
ALTER TABLE "ai_checks" ADD CONSTRAINT "ai_checks_question_id_ai_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."ai_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_questions" ADD CONSTRAINT "ai_questions_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backlink_changes" ADD CONSTRAINT "backlink_changes_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backlink_checks" ADD CONSTRAINT "backlink_checks_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paid_calls" ADD CONSTRAINT "paid_calls_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "paid_calls_at_idx" ON "paid_calls" USING btree ("at");--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_kind" CHECK ("jobs"."kind" in ('first_report','write_draft','change_draft','publish','discover','sync_changes','submit_sitemap','hub_push','profile','run_now','business_draft','ai_questions','ai_check','backlinks'));