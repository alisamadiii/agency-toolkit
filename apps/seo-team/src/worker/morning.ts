import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clientLogos, clients, runs, settings } from "@/db/schema";
import { wallClock } from "@/lib/dates";
import { collectWindow } from "@/lib/schedule";
import { domainOf } from "@/lib/sites";
import { activeClients, collectClient } from "./collect";
import { changesAll } from "./changes";
import { checkAllSites } from "./fixer";
import { refreshSitemaps } from "./sitemaps";
import { discoverRepos, discoverSites } from "./discover";
import type { GitHub } from "./github";
import type { Google } from "./google/api";
import type { Business } from "./google/business";
import { refreshProfiles } from "./profile";
import { findLogo } from "./logo";
import { log } from "./log";
import { isoWeekday, weeklyChecks } from "./weekly";
import { trimAiLog } from "./ai-log";
import { logRun, trimLog } from "./log-entry";

export const COLLECT_AT_ONCE = 3;
let lastChangesDay: string | null = null;
const RETRY_AFTER_MS = 30_000;

export async function loadSettings(db: Db) {
  const [s] = await db.select().from(settings).limit(1);
  return { reportTime: s?.reportTime ?? "07:00", timeZone: s?.timeZone ?? "America/New_York", localWeekday: s?.localWeekday ?? 1 };
}

/**
 * Claims one line in `runs` for this job, client and day. A second call the same day gets nothing,
 * unless the first one died half way (no result after 30 minutes) or `force` is set.
 */
export async function claimRun(db: Db, job: "collect" | "profile", clientId: string, day: string, force = false): Promise<number | null> {
  const rows = await db.execute<{ id: number }>(sql`
    insert into runs (job, client_id, for_day) values (${job}, ${clientId}, ${day})
    on conflict (job, client_id, for_day) do update set started_at = now(), ended_at = null, ok = null, error = null
      where ${force} or (runs.ok is null and runs.started_at < now() - interval '30 minutes')
    returning id`);
  return rows[0]?.id ?? null;
}

/** Records how a run ended, and writes its row on the client's Log tab. */
export async function finishRun(db: Db, id: number, ok: boolean, error?: string) {
  await db.update(runs).set({ ok, error: error?.slice(0, 500) ?? null, endedAt: new Date() }).where(eq(runs.id, id));
  await logRun(db, id);
}

/** Runs `work` for every item, at most `limit` at a time. One failure never stops the others. */
export async function eachLimited<T>(items: T[], limit: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      try { await work(item); } catch (e) { log("error", `unexpected: ${(e as Error).message}`); }
    }
  }));
}

/** Logo, best effort: a site without one shows its name, and a failure here never fails the numbers. */
export async function refreshLogo(db: Db, client: typeof clients.$inferSelect) {
  const domain = domainOf(client.website);
  if (!domain) return;
  try {
    const png = await findLogo(domain);
    if (!png) return;
    await db.insert(clientLogos).values({ clientId: client.id, png }).onConflictDoUpdate({ target: clientLogos.clientId, set: { png, updatedAt: new Date() } });
    await db.update(clients).set({ logoPath: `/logos/${client.id}?v=${Date.now().toString(36)}` }).where(eq(clients.id, client.id));
  } catch (e) {
    log("warn", `${client.name}: no logo (${(e as Error).message})`);
  }
}

/** Collects every client once for the owner's day. Safe to call every minute and after a restart. */
export async function collectAll(db: Db, google: Google, day: string, force = false) {
  try { await discoverSites(db, google); } catch (e) { log("warn", `could not list Google websites: ${(e as Error).message}`); }
  const list = await activeClients(db);
  await eachLimited(list, COLLECT_AT_ONCE, async (client) => {
    const id = await claimRun(db, "collect", client.id, day, force);
    if (id === null) return;
    const today = day;
    let error: Error | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await collectClient(db, google, client, today);
        await refreshSitemaps(db, google, client).catch((e) => log("warn", `${client.name}: no sitemap status: ${(e as Error).message}`));
        if (!client.logoPath) await refreshLogo(db, client);
        await finishRun(db, id, true);
        log("info", `${client.name}: collected (Google data to ${r.lastDay ?? "none"}, ${r.gscDays} search days, ${r.gaDays} visitor days)`);
        return;
      } catch (e) {
        error = e as Error;
        if (attempt === 0) await new Promise((r) => setTimeout(r, RETRY_AFTER_MS));
      }
    }
    await finishRun(db, id, false, error?.message);
    log("error", `${client.name}: collect failed: ${error?.message}`);
  });
}

/** After report time, a client that collected today has its first report. Until then it reads "Setting up". */
export async function markFirstReports(db: Db, day: string) {
  await db.update(clients).set({ firstReportAt: new Date() }).where(and(
    isNull(clients.firstReportAt),
    sql`exists (select 1 from runs r where r.job = 'collect' and r.client_id = ${clients.id} and r.for_day = ${day} and r.ok)`,
  ));
}

/** Called every minute. */
export async function morningTick(db: Db, google: Google, gh: GitHub | null, biz: Business | null, now = new Date()) {
  const s = await loadSettings(db);
  const w = collectWindow(now, s.timeZone, s.reportTime);
  if (!w.due) return;
  await collectAll(db, google, w.day);
  await refreshProfiles(db, biz, w.day);
  // Website changes once a day, after the numbers. claimRun's ledger is per job, so this rides on the collect day.
  if (lastChangesDay !== w.day) {
    lastChangesDay = w.day;
    await trimAiLog(db).catch((e) => log("warn", `could not trim the AI log: ${(e as Error).message}`));
    await trimLog(db).catch((e) => log("warn", `could not trim the Log tab: ${(e as Error).message}`));
    await checkAllSites(db);
    if (gh) { await discoverRepos(db, gh); await changesAll(db, gh, s.timeZone); }
    // AI answers and Backlinks, once a week on the local-rankings day, after Fixer has read the pages.
    if (isoWeekday(w.day) === s.localWeekday) await weeklyChecks(db, w.day).catch((e) => log("error", `weekly: ${(e as Error).message}`));
  }
  const [h, m] = s.reportTime.split(":").map(Number);
  if (wallClock(now, s.timeZone).minutes >= h * 60 + m) await markFirstReports(db, w.day);
}
