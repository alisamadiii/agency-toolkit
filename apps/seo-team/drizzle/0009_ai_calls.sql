CREATE TABLE "ai_calls" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ai_calls_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"client_id" uuid,
	"task" text NOT NULL,
	"subject" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ms" integer,
	"outcome" text NOT NULL,
	"reason" text,
	"input" jsonb,
	"output" jsonb,
	CONSTRAINT "ai_calls_outcome" CHECK ("ai_calls"."outcome" in ('pending','saved','dropped','failed','usage_limit'))
);
--> statement-breakpoint
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_calls_client_id_started_at_idx" ON "ai_calls" USING btree ("client_id","started_at" DESC NULLS LAST);