import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { blogIdeas, changeReviews, clients, commits, connections, drafts, githubRepos, jobs, gaDaily, gaSources, gaTotals, googleSites, gscDaily, gscRows, keywords, rankPoints, rankRivals, runs, settings, siteChecks, sitePages, sitemaps, suggestions } from "@/db/schema";
import type { SuggestionRow } from "@/components/page/SuggestionList";
import { byLine, bySuggestionOrder } from "./team";
import { changeDays } from "./changes";
import { rankRepos } from "./sites";
import { shiftDay } from "./dates";
import { canCompare, gaPoints, gscView, type GaDay, type GscDay } from "./metrics";
import type { RangeId } from "./periods";
import { pairSites, type GoogleSite } from "./sites";
import { clientStatus, type Priority, type Status } from "./status";

export type Client = typeof clients.$inferSelect;

export const getSettings = cache(async () => {
  const [s] = await db.select().from(settings).limit(1);
  return {
    ownerName: s?.ownerName ?? "Ali", timeZone: s?.timeZone ?? "America/New_York", reportTime: s?.reportTime ?? "07:00:00",
    toDiscord: s?.toDiscord ?? true, toEmail: s?.toEmail ?? false, email: s?.email ?? null, localWeekday: s?.localWeekday ?? 1, weeklyBlogs: s?.weeklyBlogs ?? true,
  };
});

/** Days kept for the charts: two 3-month periods. */
const HISTORY = 182;

async function gscDays(ids: string[]) {
  if (!ids.length) return new Map<string, GscDay[]>();
  const rows = await db.select().from(gscDaily)
    .where(and(inArray(gscDaily.clientId, ids), gte(gscDaily.day, sql`current_date - ${HISTORY + 14}::int`)))
    .orderBy(asc(gscDaily.day));
  const out = new Map<string, GscDay[]>();
  for (const r of rows) out.set(r.clientId, [...(out.get(r.clientId) ?? []), r]);
  return out;
}

const lastDayOf = (rows: GscDay[] | undefined) => (rows?.length ? rows[rows.length - 1].day : null);

async function openPriorities(ids: string[]) {
  const out = new Map<string, Priority[]>();
  if (!ids.length) return out;
  const rows = await db.select({ clientId: suggestions.clientId, priority: suggestions.priority }).from(suggestions)
    .where(and(inArray(suggestions.clientId, ids), eq(suggestions.status, "open")));
  for (const r of rows) out.set(r.clientId, [...(out.get(r.clientId) ?? []), r.priority as Priority]);
  return out;
}

async function lastCollects(ids: string[]) {
  const out = new Map<string, { forDay: string; ok: boolean | null; endedAt: Date | null; error: string | null }[]>();
  if (!ids.length) return out;
  const rows = await db.select({ clientId: runs.clientId, forDay: runs.forDay, ok: runs.ok, endedAt: runs.endedAt, error: runs.error }).from(runs)
    .where(and(eq(runs.job, "collect"), inArray(runs.clientId, ids))).orderBy(desc(runs.forDay));
  for (const r of rows) out.set(r.clientId!, [...(out.get(r.clientId!) ?? []), r]);
  return out;
}

/** Status is worked out by plain rules on the last 7 days, never by Claude, and never changes with the range control. */
function statusOf(c: Client, days: GscDay[] | undefined, open: Priority[]): Status {
  const last = lastDayOf(days);
  if (!c.firstReportAt || (!last && !c.gaProperty)) return clientStatus({ hasData: false, clicksNow: 0, clicksBefore: 0, open });
  const v = last ? gscView(days!, "7d", last) : null;
  return clientStatus({ hasData: true, clicksNow: v?.now.clicks ?? 0, clicksBefore: v?.before?.clicks ?? v?.now.clicks ?? 0, open });
}

const STATUS_ORDER: Record<Status, number> = { needs_you: 0, quick_win: 1, all_good: 2, setting_up: 3 };

/** Every client with its status, needs-you first then by name. Used by the rail and the dashboard. */
export const getClients = cache(async () => {
  const list = await db.select().from(clients).where(isNull(clients.archivedAt)).orderBy(asc(clients.name));
  const ids = list.map((c) => c.id);
  const [days, open, collects] = await Promise.all([gscDays(ids), openPriorities(ids), lastCollects(ids)]);
  return list
    .map((c) => ({ ...c, status: statusOf(c, days.get(c.id), open.get(c.id) ?? []), days: days.get(c.id) ?? [], open: open.get(c.id) ?? [], collects: collects.get(c.id) ?? [] }))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
});
export type ClientWithStatus = Awaited<ReturnType<typeof getClients>>[number];

export async function gaTotalsFor(ids: string[], range: RangeId) {
  const out = new Map<string, { now?: { visitors: number; leads: number | null }; before?: { visitors: number; leads: number | null }; lastDay: string | null }>();
  if (!ids.length) return out;
  const rows = await db.select().from(gaTotals).where(and(inArray(gaTotals.clientId, ids), eq(gaTotals.range, range)));
  for (const r of rows) {
    const e = out.get(r.clientId) ?? { lastDay: r.lastDay };
    e[r.period as "now" | "before"] = { visitors: r.visitors, leads: r.leads };
    out.set(r.clientId, e);
  }
  return out;
}

/** Visitors and calls and forms for one client: totals from Google, daily points for the chart. */
export async function gaFor(client: Client, range: RangeId) {
  if (!client.gaProperty) return null;
  const t = (await gaTotalsFor([client.id], range)).get(client.id);
  if (!t?.now || !t.lastDay) return null;
  const days: GaDay[] = await db.select({ day: gaDaily.day, visitors: gaDaily.visitors, leads: gaDaily.leads }).from(gaDaily)
    .where(and(eq(gaDaily.clientId, client.id), gte(gaDaily.day, shiftDay(t.lastDay, -HISTORY)))).orderBy(asc(gaDaily.day));
  const first = days[0]?.day ?? null;
  const p = gaPoints(days, range, t.lastDay);
  const compare = canCompare(first, range, t.lastDay);
  const sources = await db.select().from(gaSources).where(and(eq(gaSources.clientId, client.id), eq(gaSources.range, range))).orderBy(desc(gaSources.visitors));
  return {
    lastDay: t.lastDay,
    tracked: t.now.leads !== null,
    now: t.now,
    before: compare ? t.before ?? null : null,
    points: p,
    sources: sources.map((s) => ({ source: s.source, visitors: s.visitors })),
    days,
  };
}

export function gscFor(c: ClientWithStatus, range: RangeId) {
  const last = lastDayOf(c.days);
  return last ? { lastDay: last, ...gscView(c.days, range, last) } : null;
}

export async function topRows(clientId: string, range: RangeId, kind: string, limit = 250) {
  return db.select().from(gscRows)
    .where(and(eq(gscRows.clientId, clientId), eq(gscRows.range, range), eq(gscRows.period, "now"), eq(gscRows.kind, kind)))
    .orderBy(desc(gscRows.clicks), desc(gscRows.impressions)).limit(limit);
}

/** Websites in the Google account that are not clients yet, paired by domain. */
export async function getFoundSites() {
  const [sites, taken, [seen]] = await Promise.all([
    db.select().from(googleSites),
    db.select({ website: clients.website }).from(clients).where(isNull(clients.archivedAt)),
    db.select({ at: sql<Date | null>`max(${googleSites.seenAt})` }).from(googleSites),
  ]);
  const lookedAt = seen?.at ? new Date(seen.at).toISOString() : null;
  // Older than 10 minutes: opening Add a client asks the worker to look again.
  const fresh = lookedAt !== null && Date.now() - Date.parse(lookedAt) < 10 * 60_000;
  const all = (sites as GoogleSite[]).map(({ kind, id, name, url, account }) => ({ kind, id, name, url, account }));
  return { found: pairSites(all, taken.map((t) => t.website)), sites: all, lookedAt, fresh };
}

/* ---------- Milestone 2: the team's pages ---------- */

/**
 * Open suggestions, plus ones answered in the last day so Undo stays in reach.
 * A "Not now" whose 7 days are up reads as open again.
 */
export async function suggestionRows(where: { clientId?: string; foundBy?: string; writtenBy?: string }, withClient = false): Promise<SuggestionRow[]> {
  const rows = await db.select({ s: suggestions, client: clients.name }).from(suggestions).innerJoin(clients, eq(clients.id, suggestions.clientId))
    .where(and(
      isNull(clients.archivedAt),
      where.clientId ? eq(suggestions.clientId, where.clientId) : undefined,
      where.foundBy ? eq(suggestions.foundBy, where.foundBy) : undefined,
      where.writtenBy ? eq(suggestions.writtenBy, where.writtenBy) : undefined,
      sql`(${suggestions.status} = 'open'
        or (${suggestions.status} = 'skipped' and ${suggestions.askAgainOn} <= current_date)
        or (${suggestions.status} in ('approved','skipped') and ${suggestions.answeredAt} > now() - interval '1 day'
            and not exists (select 1 from drafts d where d.suggestion_id = ${suggestions.id})))`,
    ));
  return rows
    .map(({ s, client }) => ({ ...s, client }))
    .sort(bySuggestionOrder)
    .map((s) => ({
      id: s.id, priority: s.priority, title: s.title, why: s.why, before: s.beforeText, after: s.afterText,
      agent: s.foundBy as SuggestionRow["agent"], by: byLine(s.foundBy, s.writtenBy, withClient ? s.client : undefined),
      status: (s.status === "skipped" && s.askAgainOn && s.askAgainOn <= new Date().toISOString().slice(0, 10) ? "open" : s.status) as SuggestionRow["status"],
    }));
}

/** "The team could not write suggestions today." when the latest daily Claude run failed but numbers arrived. */
export async function teamNotice(clientIds: string[]) {
  if (!clientIds.length) return undefined;
  const failed = await db.execute<{ n: number }>(sql`
    select count(*)::int n from runs r
    where r.job = 'daily' and r.ok = false and r.client_id in ${sql`(${sql.join(clientIds.map((id) => sql`${id}`), sql`, `)})`}
      and r.for_day = (select max(for_day) from runs x where x.job = 'collect' and x.client_id = r.client_id and x.ok)`);
  return failed[0]?.n ? "The team could not write suggestions today." : undefined;
}

export const draftsReady = cache(async () => {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(drafts).innerJoin(clients, eq(clients.id, drafts.clientId))
    .where(and(eq(drafts.status, "ready"), isNull(clients.archivedAt)));
  return r?.n ?? 0;
});

export async function draftList() {
  return db.select({ d: drafts, client: clients.name, repo: clients.repo }).from(drafts).innerJoin(clients, eq(clients.id, drafts.clientId))
    .where(and(isNull(clients.archivedAt), sql`(${drafts.status} <> 'discarded' or ${drafts.createdAt} > now() - interval '1 day')`,
      sql`(${drafts.status} <> 'published' or ${drafts.publishedAt} > now() - interval '7 days')`))
    .orderBy(asc(drafts.createdAt));
}

export async function latestCheck(clientId: string) {
  const [c] = await db.select().from(siteChecks).where(eq(siteChecks.clientId, clientId)).orderBy(desc(siteChecks.checkedAt)).limit(1);
  return c ? { ...c, hiddenPages: c.hiddenPages as { url: string; reason: string }[], brokenLinks: c.brokenLinks as { from: string; to: string; status: number }[], copies: c.copies as { url: string; reason: string }[], pageIssues: c.pageIssues as { url: string; issue: string }[] } : null;
}

/** Website > Pages: every page Fixer read this morning, in the sitemap first, then by path. */
export async function pagesFor(clientId: string) {
  return db.select().from(sitePages).where(eq(sitePages.clientId, clientId)).orderBy(desc(sitePages.inSitemap), asc(sitePages.path));
}

/** This week's blog idea: the lowest place still open or being written. */
export async function blogIdea(clientId: string) {
  const [b] = await db.select().from(blogIdeas)
    .where(and(eq(blogIdeas.clientId, clientId), sql`${blogIdeas.weekOf} = (select max(week_of) from blog_ideas where client_id = ${clientId})`, sql`${blogIdeas.status} in ('open','writing')`))
    .orderBy(asc(blogIdeas.place)).limit(1);
  return b ? { ...b, points: (b.points as string[]) ?? [] } : null;
}

/** Atlas: every active search with its latest and previous averages, and the map and rivals for one of them. */
export async function atlasFor(clientId: string, pick?: string) {
  const words = await db.select().from(keywords).where(and(eq(keywords.clientId, clientId), eq(keywords.active, true))).orderBy(desc(keywords.monthlySearches));
  if (!words.length) return null;
  const ids = words.map((w) => w.id);
  const points = await db.select().from(rankPoints).where(inArray(rankPoints.keywordId, ids)).orderBy(desc(rankPoints.checkedOn));
  const days = [...new Set(points.map((p) => p.checkedOn))].sort().reverse();
  const [last, prev] = days;
  if (!last) return { words: words.map((w) => ({ ...w, avg: null as number | null, before: null as number | null })), checkedOn: null, map: null, rivals: [], chosen: null };
  const avg = (id: string, day: string | undefined) => {
    const r = points.filter((p) => p.keywordId === id && p.checkedOn === day).map((p) => p.rank);
    return r.length ? +(r.reduce((a, b) => a + b, 0) / r.length).toFixed(1) : null;
  };
  const list = words.map((w) => ({ ...w, avg: avg(w.id, last), before: prev ? avg(w.id, prev) : null }));
  const chosen = list.find((w) => w.id === pick) ?? list.find((w) => w.avg !== null) ?? list[0];
  const map = points.filter((p) => p.keywordId === chosen.id && p.checkedOn === last).map((p) => ({ x: p.x, y: p.y, rank: p.rank }));
  const rivals = await db.select().from(rankRivals).where(and(eq(rankRivals.keywordId, chosen.id), eq(rankRivals.checkedOn, last))).orderBy(asc(rankRivals.averageRank));
  return { words: list, checkedOn: last, map, rivals, chosen };
}

/** Maps spot on the dashboard: the average over every search Atlas follows, at the latest check. */
export async function mapsSpots(clientIds: string[]) {
  const out = new Map<string, number>();
  if (!clientIds.length) return out;
  const rows = await db.execute<{ client_id: string; avg: number }>(sql`
    select k.client_id, round(avg(p.rank)::numeric, 1)::float as avg
    from rank_points p join keywords k on k.id = p.keyword_id
    where k.active and k.client_id in (${sql.join(clientIds.map((id) => sql`${id}`), sql`, `)})
      and p.checked_on = (select max(p2.checked_on) from rank_points p2 join keywords k2 on k2.id = p2.keyword_id where k2.client_id = k.client_id)
    group by k.client_id`);
  for (const r of rows) out.set(r.client_id, r.avg);
  return out;
}

export async function connectionStates() {
  const rows = await db.select().from(connections);
  return Object.fromEntries(rows.map((r) => [r.name, r])) as Record<string, typeof connections.$inferSelect | undefined>;
}

/* ---------- Website changes ---------- */

export async function changesFor(clientId: string) {
  const [rows, reviews] = await Promise.all([
    db.select({ sha: commits.sha, day: commits.day, title: commits.title, url: commits.url }).from(commits).where(eq(commits.clientId, clientId)).orderBy(asc(commits.at)),
    db.select().from(changeReviews).where(eq(changeReviews.clientId, clientId)),
  ]);
  return { days: changeDays(rows), reviews: new Map(reviews.map((r) => [r.day, r])) };
}

/** Repos the worker's token can see, the one matching the client's website first. */
export async function repoChoices(website: string) {
  const repos = await db.select().from(githubRepos).orderBy(asc(githubRepos.fullName));
  return rankRepos(repos, website);
}

export async function changesJobBusy(clientId: string) {
  const [j] = await db.select({ id: jobs.id }).from(jobs)
    .where(and(eq(jobs.kind, "sync_changes"), sql`${jobs.status} in ('waiting','running')`, sql`${jobs.payload}->>'clientId' = ${clientId}`)).limit(1);
  return !!j;
}

/** What Google says about the client's sitemaps, and the last time the owner pressed Resubmit. */
export async function sitemapState(clientId: string) {
  const [list, [job]] = await Promise.all([
    db.select().from(sitemaps).where(eq(sitemaps.clientId, clientId)).orderBy(asc(sitemaps.path)),
    db.select({ status: jobs.status, error: jobs.error, createdAt: jobs.createdAt }).from(jobs)
      .where(and(eq(jobs.kind, "submit_sitemap"), sql`${jobs.payload}->>'clientId' = ${clientId}`)).orderBy(desc(jobs.id)).limit(1),
  ]);
  return { list, job: job ?? null };
}

/** The owner's last "Run now": still going, or when it ended and how. */
export async function runNowState() {
  const [j] = await db.select({ status: jobs.status, error: jobs.error, createdAt: jobs.createdAt }).from(jobs)
    .where(eq(jobs.kind, "run_now")).orderBy(desc(jobs.id)).limit(1);
  return j ?? null;
}
