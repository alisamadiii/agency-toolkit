CREATE TABLE "rank_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scan_id" uuid NOT NULL,
	"row" integer NOT NULL,
	"col" integer NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"rank" integer,
	"error" text,
	CONSTRAINT "rank_points_scan_cell" UNIQUE("scan_id","row","col")
);
--> statement-breakpoint
CREATE TABLE "rank_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_id" text NOT NULL,
	"keyword" text NOT NULL,
	"grid_size" integer NOT NULL,
	"spacing_meters" integer NOT NULL,
	"center_lat" double precision NOT NULL,
	"center_lng" double precision NOT NULL,
	"avg_rank" real,
	"top3_share" real NOT NULL,
	"found_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rank_points" ADD CONSTRAINT "rank_points_scan_id_rank_scans_id_fk" FOREIGN KEY ("scan_id") REFERENCES "public"."rank_scans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_scans" ADD CONSTRAINT "rank_scans_place_id_leads_place_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."leads"("place_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rank_points_scan_idx" ON "rank_points" USING btree ("scan_id");--> statement-breakpoint
CREATE INDEX "rank_scans_place_keyword_idx" ON "rank_scans" USING btree ("place_id","keyword","created_at");--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'agency_ios') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "rank_scans", "rank_points" TO agency_ios;
  END IF;
END $$;
