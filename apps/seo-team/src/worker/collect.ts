import { and, eq, gte, lte, max, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clients, gaDaily, gaSources, gaTotals, gscDaily, gscRows } from "@/db/schema";
import { shiftDay } from "@/lib/dates";
import { keepTop } from "@/lib/top-rows";
import { periods, RANGES, type RangeId } from "@/lib/periods";
import { domainOf } from "@/lib/sites";
import { groupSources } from "@/lib/sources";
import { fetchOnDomain } from "./safe-fetch";
import type { Google, GaReport } from "./google/api";

const RANGE_IDS = Object.keys(RANGES) as RangeId[];
const KINDS = [["query", "query"], ["page", "page"], ["country", "country"], ["device", "device"], ["appearance", "searchAppearance"]] as const;
export const FIRST_RUN_DAYS = 182; // two 91-day periods: "3 months" and the period before it
export const REREAD_DAYS = 10; // Google still corrects the last few days

type Client = typeof clients.$inferSelect;
export type CollectResult = { lastDay: string | null; gscDays: number; gaDays: number };

/**
 * Everything for one client. Each table is replaced inside a transaction for the window it covers,
 * so running it twice with the same answers from Google leaves the same rows.
 */
export async function collectClient(db: Db, google: Google, client: Client, today: string): Promise<CollectResult> {
  let lastDay: string | null = null, gscDays = 0, gaDays = 0;

  // A one-address property must match where the home page really ends up, or its numbers fall to zero after a move.
  if (client.gscProperty && !client.gscProperty.startsWith("sc-domain:")) {
    const domain = domainOf(client.website);
    try {
      const home = domain ? await fetchOnDomain(`https://${domain}/`, domain) : null;
      if (home) await db.update(clients).set({ homeUrl: `${home.url.protocol}//${home.url.host}/` }).where(eq(clients.id, client.id));
    } catch { /* the site being down is Fixer's job, not a reason to skip the numbers */ }
  }

  if (client.gscProperty) {
    const site = client.gscProperty;
    // The newest day Google has finished counting. Usually 2 to 3 days behind.
    const probe = await google.gscQuery(site, { startDate: shiftDay(today, -REREAD_DAYS - 2), endDate: today, dimensions: ["date"] });
    lastDay = probe.reduce<string | null>((m, r) => (m === null || r.keys[0] > m ? r.keys[0] : m), null);
    if (lastDay) {
      const [{ have }] = await db.select({ have: max(gscDaily.day) }).from(gscDaily).where(eq(gscDaily.clientId, client.id));
      const from = have ? [shiftDay(lastDay, 1 - REREAD_DAYS), shiftDay(have, 1 - REREAD_DAYS)].sort()[0] : shiftDay(lastDay, 1 - FIRST_RUN_DAYS);
      const start = from < shiftDay(lastDay, 1 - FIRST_RUN_DAYS) ? shiftDay(lastDay, 1 - FIRST_RUN_DAYS) : from;
      const days = await google.gscQuery(site, { startDate: start, endDate: lastDay, dimensions: ["date"] });
      gscDays = days.length;

      const tops: (typeof gscRows.$inferInsert)[] = [];
      for (const range of RANGE_IDS) {
        const p = periods(range, lastDay);
        for (const period of ["now", "before"] as const) {
          for (const [kind, dimension] of KINDS) {
            // Every row Google has (up to 25,000), then the top ones by clicks and by times seen.
            const rows = await google.gscQuery(site, { startDate: p[period].start, endDate: p[period].end, dimensions: [dimension] });
            for (const r of keepTop(rows))
              tops.push({ clientId: client.id, range, period, kind, key: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: r.position, lastDay });
          }
        }
      }

      await db.transaction(async (tx) => {
        await tx.delete(gscDaily).where(and(eq(gscDaily.clientId, client.id), gte(gscDaily.day, start), lte(gscDaily.day, lastDay!)));
        if (days.length)
          await tx.insert(gscDaily).values(days.map((r) => ({ clientId: client.id, day: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: r.position })));
        await tx.delete(gscRows).where(eq(gscRows.clientId, client.id));
        for (let i = 0; i < tops.length; i += 1000) await tx.insert(gscRows).values(tops.slice(i, i + 1000));
      });
    }
  }

  if (client.gaProperty) {
    const property = client.gaProperty;
    // Same dates as Search Console so the pages compare like with like. Without it, yesterday.
    const gaLast = lastDay ?? shiftDay(today, -1);
    const tracked = await google.gaHasKeyEvents(property);
    const metrics = [{ name: "activeUsers" }, ...(tracked ? [{ name: "keyEvents" }] : [])];
    const [{ have }] = await db.select({ have: max(gaDaily.day) }).from(gaDaily).where(eq(gaDaily.clientId, client.id));
    const oldest = shiftDay(gaLast, 1 - FIRST_RUN_DAYS);
    const fromHave = have ? [shiftDay(gaLast, 1 - REREAD_DAYS), shiftDay(have, 1 - REREAD_DAYS)].sort()[0] : oldest;
    const start = fromHave < oldest ? oldest : fromHave;

    const daily = await google.gaReport(property, { dateRanges: [{ startDate: start, endDate: gaLast }], dimensions: [{ name: "date" }], metrics, limit: 1000 });
    const dayRows = rowsOf(daily).map((r) => ({
      clientId: client.id,
      day: `${r.d[0].slice(0, 4)}-${r.d[0].slice(4, 6)}-${r.d[0].slice(6, 8)}`,
      visitors: r.m[0],
      leads: tracked ? r.m[1] : null,
    }));
    gaDays = dayRows.length;

    const totals: (typeof gaTotals.$inferInsert)[] = [];
    const sources: (typeof gaSources.$inferInsert)[] = [];
    for (const range of RANGE_IDS) {
      const p = periods(range, gaLast);
      for (const period of ["now", "before"] as const) {
        // People are not additive across days, so ask Google for each period's total.
        const t = rowsOf(await google.gaReport(property, { dateRanges: [{ startDate: p[period].start, endDate: p[period].end }], metrics }))[0];
        totals.push({ clientId: client.id, range, period, visitors: t?.m[0] ?? 0, leads: tracked ? t?.m[1] ?? 0 : null, lastDay: gaLast });
      }
      const s = await google.gaReport(property, {
        dateRanges: [{ startDate: p.now.start, endDate: p.now.end }],
        dimensions: [{ name: "sessionSource" }, { name: "sessionMedium" }, { name: "sessionCampaignName" }],
        metrics: [{ name: "activeUsers" }],
        limit: 500,
      });
      for (const g of groupSources(rowsOf(s).map((r) => ({ source: r.d[0], medium: r.d[1], campaign: r.d[2], visitors: r.m[0] }))))
        sources.push({ clientId: client.id, range, source: g.source, visitors: g.visitors, lastDay: gaLast });
    }

    await db.transaction(async (tx) => {
      await tx.delete(gaDaily).where(and(eq(gaDaily.clientId, client.id), gte(gaDaily.day, start), lte(gaDaily.day, gaLast)));
      if (dayRows.length) await tx.insert(gaDaily).values(dayRows);
      // A property that stops tracking key events shows "Not tracked" for the whole history, never a 0.
      if (!tracked) await tx.update(gaDaily).set({ leads: null }).where(eq(gaDaily.clientId, client.id));
      await tx.delete(gaTotals).where(eq(gaTotals.clientId, client.id));
      await tx.insert(gaTotals).values(totals);
      await tx.delete(gaSources).where(eq(gaSources.clientId, client.id));
      if (sources.length) await tx.insert(gaSources).values(sources);
    });
  }

  return { lastDay, gscDays, gaDays };
}

function rowsOf(r: GaReport) {
  return (r.rows ?? []).map((row) => ({
    d: (row.dimensionValues ?? []).map((v) => v.value),
    m: (row.metricValues ?? []).map((v) => Math.round(Number(v.value) || 0)),
  }));
}

/** Clients the morning run reads. */
export const activeClients = (db: Db) => db.select().from(clients).where(sql`${clients.archivedAt} is null`).orderBy(clients.name);
