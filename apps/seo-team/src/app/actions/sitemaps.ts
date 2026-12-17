"use server";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";

/** Asks the worker to resubmit the client's sitemap to Google, unless it is already doing so. */
export async function resubmitSitemap(clientId: string) {
  await db.execute(sql`
    insert into jobs (kind, payload)
    select 'submit_sitemap', jsonb_build_object('clientId', ${clientId}::text)
    where not exists (select 1 from jobs where kind = 'submit_sitemap' and status in ('waiting','running') and payload->>'clientId' = ${clientId})`);
  revalidatePath("/", "layout");
}
