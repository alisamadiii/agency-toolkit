import { sql } from "drizzle-orm";
import type { Db } from "@/db";
import { adGroups, businessAnswers, clients } from "@/db/schema";
import { fromHub } from "@/lib/business-info";
import { domainOf } from "@/lib/sites";

/** One Client Hub project: its website, and agency_client.business_info and ad_campaigns as they are. */
export type HubRow = { projectId: string; website: string | null; businessInfo: unknown; adCampaigns: unknown };

/**
 * Moves the Business answers from Client Hub, once, before the Hub drops them (BUILD_SPEC 7c). Matches clients by
 * Client Hub project id when the client has one, else by website domain. Upserts by client and by group id, so running it twice gives the same rows.
 */
export async function moveFromHub(db: Db, rows: HubRow[]) {
  const list = await db.select({ id: clients.id, website: clients.website, hub: clients.hubProjectId }).from(clients).where(sql`${clients.archivedAt} is null`);
  const byDomain = new Map(list.map((c) => [domainOf(c.website), c.id]));
  const byHub = new Map(list.filter((c) => c.hub).map((c) => [c.hub, c.id]));
  const report: { website: string; result: string }[] = [];
  for (const r of rows) {
    const domain = r.website ? domainOf(r.website) : null;
    const clientId = byHub.get(r.projectId) ?? (domain ? byDomain.get(domain) : undefined);
    if (!clientId) { report.push({ website: r.website ?? "(no website)", result: "no matching client" }); continue; }
    const { answers, groups } = fromHub(r.businessInfo, r.adCampaigns);
    if (!Object.keys(answers).length && !groups.length) { report.push({ website: r.website ?? domain!, result: "nothing saved in Client Hub" }); continue; }
    await db.transaction(async (tx) => {
      if (Object.keys(answers).length)
        await tx.insert(businessAnswers).values({ clientId, answers })
          .onConflictDoUpdate({ target: businessAnswers.clientId, set: { answers, updatedAt: new Date() } });
      for (const g of groups) {
        const values = { clientId, name: g.name, niche: g.niche, keywords: g.keywords, adText: g.adText, position: g.position };
        if (g.id) await tx.insert(adGroups).values({ id: g.id, ...values }).onConflictDoUpdate({ target: adGroups.id, set: values });
        else await tx.insert(adGroups).values(values); // no hub id to match on: Client Hub always has one, so this is rare
      }
    });
    report.push({ website: domain!, result: `${Object.keys(answers).length} answers, ${groups.length} keyword groups` });
  }
  return report;
}
