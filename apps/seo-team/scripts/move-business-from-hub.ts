/**
 * Moves each client's Business answers and keyword groups from Client Hub, once (BUILD_SPEC 7c).
 *
 *   pnpm business:move           shows what would move, writes nothing
 *   pnpm business:move --write   saves it; safe to run again
 *
 * Needs HUB_DATABASE_URL (read only is enough) next to DATABASE_URL. Only after this has run, and been checked,
 * can Client Hub drop agency_client.business_info and ad_campaigns.
 */
import postgres from "postgres";
import { db } from "@/db";
import { fromHub } from "@/lib/business-info";
import { moveFromHub, type HubRow } from "@/worker/hub-move";

const url = process.env.HUB_DATABASE_URL;
if (!url) { console.error("Set HUB_DATABASE_URL to the Client Hub database first."); process.exit(1); }
const write = process.argv.includes("--write");

const hub = postgres(url, { max: 1, onnotice: () => {} });
const rows = (await hub<{ projectId: string; website: string | null; businessInfo: unknown; adCampaigns: unknown }[]>`
  select ac.project_id::text as "projectId", hp.website_url as website, ac.business_info as "businessInfo", ac.ad_campaigns as "adCampaigns"
  from agency_client ac left join hub_project hp on hp.id = ac.project_id
  where ac.business_info is not null or ac.ad_campaigns is not null`) as HubRow[];
await hub.end();

if (!write) {
  for (const r of rows) {
    const { answers, groups } = fromHub(r.businessInfo, r.adCampaigns);
    console.log(`${r.website ?? r.projectId}: ${Object.keys(answers).length} answers, ${groups.length} keyword groups`);
  }
  console.log(`\n${rows.length} Client Hub projects have Business answers. Nothing was saved. Run again with --write to move them.`);
} else {
  for (const r of await moveFromHub(db, rows)) console.log(`${r.website}: ${r.result}`);
}
process.exit(0);
