CREATE TABLE "site_pages" (
	"client_id" uuid NOT NULL,
	"path" text NOT NULL,
	"in_sitemap" boolean NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"robots" text DEFAULT '' NOT NULL,
	"canonical" text,
	"og_image" text,
	"og_width" integer,
	"og_height" integer,
	"og_checked_at" timestamp with time zone,
	"status_code" smallint,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_pages_client_id_path_pk" PRIMARY KEY("client_id","path")
);
--> statement-breakpoint
ALTER TABLE "site_pages" ADD CONSTRAINT "site_pages_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE cascade ON UPDATE no action;