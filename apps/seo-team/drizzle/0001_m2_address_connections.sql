CREATE TABLE "connections" (
	"name" text PRIMARY KEY NOT NULL,
	"ok" boolean NOT NULL,
	"detail" text,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "address" text;