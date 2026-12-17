ALTER TABLE "site_checks" ADD COLUMN "copies" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "site_checks" ADD COLUMN "pages_checked" integer;