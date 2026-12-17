import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clients, jobs } from "@/db/schema";
import { wallClock } from "@/lib/dates";
import { collectClient } from "./collect";
import { reviewChanges, syncChanges } from "./changes";
import { discoverRepos, discoverSites } from "./discover";
import { checkSite } from "./fixer";
import { refreshSitemaps, submitSitemaps } from "./sitemaps";
import type { GitHub } from "./github";
import type { Google } from "./google/api";
import { log } from "./log";
import { loadSettings, refreshLogo } from "./morning";

type Job = typeof jobs.$inferSelect;
class NoRetry extends Error {}

/**
 * Takes the oldest waiting job this worker can do. Drafts and publishing come in milestone 4; until then those jobs wait.
 * SKIP LOCKED keeps two workers from taking the same one.
 */
async function claimJob(db: Db): Promise<Job | null> {
  const rows = await db.execute<Job>(sql`
    update jobs set status = 'running', tries = tries + 1
    where id = (select id from jobs where status = 'waiting' and run_after <= now() and kind in ('discover','first_report','sync_changes','submit_sitemap') order by id for update skip locked limit 1)
    returning id, kind, payload, status, tries, run_after as "runAfter", error, created_at as "createdAt"`);
  return rows[0] ?? null;
}

async function run(db: Db, google: Google, gh: GitHub | null, job: Job) {
  if (job.kind === "submit_sitemap") {
    const { clientId } = job.payload as { clientId: string };
    const [client] = await db.select().from(clients).where(eq(clients.id, clientId));
    if (!client) return;
    try {
      const feeds = await submitSitemaps(db, google, client);
      log("info", `${client.name}: sent ${feeds.join(", ")} to Google`);
    } catch (e) {
      // A read-only Google login cannot submit. Say so plainly, and do not try again.
      const m = (e as Error).message;
      await refreshSitemaps(db, google, client).catch(() => {});
      if (/insufficient|permission|403/i.test(m)) throw new NoRetry("Google needs write access for this. Run pnpm google:connect again, then put the new token on the worker");
      throw e;
    }
    return;
  }
  if (job.kind === "sync_changes") {
    const { clientId } = job.payload as { clientId: string };
    const [client] = await db.select().from(clients).where(eq(clients.id, clientId));
    if (!client?.repo || !gh) return;
    const s = await loadSettings(db);
    const n = await syncChanges(db, gh, client, s.timeZone);
    log("info", `${client.name}: ${n} commits read from ${client.repo}`);
    await reviewChanges(db, gh, client).catch((e) => log("error", `${client.name}: reviews failed: ${(e as Error).message}`));
    return;
  }
  if (job.kind === "discover") {
    await discoverRepos(db, gh);
    const n = await discoverSites(db, google);
    log("info", `found ${n.searchConsole} Search Console and ${n.analytics} Analytics websites`);
    return;
  }
  if (job.kind === "first_report") {
    const { clientId } = job.payload as { clientId: string };
    const [client] = await db.select().from(clients).where(eq(clients.id, clientId));
    if (!client) return;
    const s = await loadSettings(db);
    await refreshLogo(db, client);
    const r = await collectClient(db, google, client, wallClock(new Date(), s.timeZone).day);
    // The numbers are real as soon as they are read, so the client leaves "Setting up" now, not tomorrow morning.
    await db.update(clients).set({ firstReportAt: new Date() }).where(and(eq(clients.id, client.id), isNull(clients.firstReportAt)));
    log("info", `${client.name}: first read done (Google data to ${r.lastDay ?? "none"})`);
    await refreshSitemaps(db, google, client).catch(() => {});
    await checkSite(db, client).catch((e) => log("warn", `${client.name}: Fixer could not check the site: ${(e as Error).message}`));
    return;
  }
  throw new Error(`"${job.kind}" is not built yet`);
}

/** Works through waiting jobs until none is left. A failed job is tried again in 5 minutes, 3 tries in all. */
export async function drainJobs(db: Db, google: Google, gh: GitHub | null) {
  for (let job = await claimJob(db); job; job = await claimJob(db)) {
    try {
      await run(db, google, gh, job);
      await db.update(jobs).set({ status: "done", error: null }).where(eq(jobs.id, job.id));
    } catch (e) {
      const message = (e as Error).message.slice(0, 500);
      const again = job.tries < 3 && !(e instanceof NoRetry);
      await db.update(jobs).set({ status: again ? "waiting" : "failed", error: message, runAfter: sql`now() + interval '5 minutes'` }).where(eq(jobs.id, job.id));
      log("error", `job ${job.id} (${job.kind}) failed: ${message}`);
    }
  }
}
