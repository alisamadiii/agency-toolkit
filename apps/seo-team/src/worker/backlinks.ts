import { and, desc, eq, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { backlinkChanges, backlinkChecks, clients, sitePages } from "@/db/schema";
import { changesOf, deadTargets, topSites } from "@/lib/backlinks";
import { shiftDay } from "@/lib/dates";
import { domainOf } from "@/lib/sites";
import type { DataForSeo } from "./dataforseo";

type Client = typeof clients.$inferSelect;
type Items<T> = { items?: T[] | null } | null;
type Summary = { backlinks?: number; referring_main_domains?: number; referring_domains?: number } | null;

/**
 * Monday's backlink check for one client (design spec 7d): totals, the sites with the most links, links new and lost
 * since the last check, and links that land on pages answering 404 with the page to send them to.
 */
export async function checkBacklinks(db: Db, dfs: DataForSeo, client: Client, day: string) {
  const target = domainOf(client.website);
  if (!target) return null;
  const [last] = await db.select({ on: backlinkChecks.checkedOn }).from(backlinkChecks)
    .where(and(eq(backlinkChecks.clientId, client.id), lt(backlinkChecks.checkedOn, day))).orderBy(desc(backlinkChecks.checkedOn)).limit(1);
  const since = `${last?.on ?? shiftDay(day, -7)} 00:00:00 +00:00`;
  const where = { clientId: client.id, task: "backlinks" };
  const base = { target, include_subdomains: true, exclude_internal_backlinks: true };
  const [summary, domains, added, lost, dead] = await Promise.all([
    dfs.post<Summary>(db, "backlinks/summary/live", base, where),
    dfs.post<Items<Parameters<typeof topSites>[0][number]>>(db, "backlinks/referring_domains/live", { ...base, limit: 10, order_by: ["backlinks,desc"] }, where),
    dfs.post<Items<Parameters<typeof changesOf>[0][number]>>(db, "backlinks/backlinks/live", { ...base, mode: "one_per_domain", backlinks_status_type: "live", filters: [["first_seen", ">", since]], limit: 50 }, where),
    dfs.post<Items<Parameters<typeof changesOf>[0][number]>>(db, "backlinks/backlinks/live", { ...base, mode: "one_per_domain", backlinks_status_type: "lost", filters: [["last_seen", ">", since]], limit: 50 }, where),
    dfs.post<Items<Parameters<typeof deadTargets>[0][number]>>(db, "backlinks/backlinks/live", { ...base, mode: "as_is", backlinks_status_type: "live", filters: [["url_to_status_code", "=", 404]], limit: 200 }, where),
  ]);
  const live = (await db.select({ path: sitePages.path }).from(sitePages).where(eq(sitePages.clientId, client.id))).map((p) => p.path);
  const row = {
    clientId: client.id, checkedOn: day,
    sites: summary?.referring_main_domains ?? summary?.referring_domains ?? 0, links: summary?.backlinks ?? 0,
    top: topSites(domains?.items ?? []), deadTargets: deadTargets(dead?.items ?? [], live).slice(0, 20),
  };
  await db.insert(backlinkChecks).values(row).onConflictDoUpdate({ target: [backlinkChecks.clientId, backlinkChecks.checkedOn], set: row });
  const changes = [
    ...changesOf(added?.items ?? []).map((c) => ({ ...c, kind: "new" as const })),
    ...changesOf(lost?.items ?? []).map((c) => ({ ...c, kind: "lost" as const })),
  ];
  if (changes.length) await db.insert(backlinkChanges).values(changes.map((c) => ({ clientId: client.id, seenOn: day, ...c }))).onConflictDoNothing();
  return { ...row, changes: changes.length };
}
