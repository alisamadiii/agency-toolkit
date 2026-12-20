import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clients, jobs } from "@/db/schema";
import { wallClock } from "@/lib/dates";
import { collectClient } from "./collect";
import { changesAll, reviewChanges, syncChanges } from "./changes";
import { discoverRepos, discoverSites } from "./discover";
import { checkAllSites, checkSite } from "./fixer";
import { refreshSitemaps, submitSitemaps } from "./sitemaps";
import type { GitHub } from "./github";
import type { Google } from "./google/api";
import type { Business } from "./google/business";
import { discoverProfiles, refreshProfile, refreshProfiles } from "./profile";
import { log } from "./log";
import { runBusinessDraft, type BusinessPayload } from "./business";
import { checkAiAnswers, proposeQuestions } from "./ai-answers";
import { checkBacklinks } from "./backlinks";
import { dataForSeo } from "./weekly";
import { writeLog } from "./log-entry";
import { describeJob } from "@/lib/log-rows";
import { collectAll, loadSettings, markFirstReports, refreshLogo } from "./morning";

type Job = typeof jobs.$inferSelect;
class NoRetry extends Error {}

/**
 * Takes the oldest waiting job this worker can do. Drafts and publishing come in milestone 4; until then those jobs wait.
 * SKIP LOCKED keeps two workers from taking the same one.
 */
async function claimJob(db: Db): Promise<Job | null> {
  const rows = await db.execute<Job>(sql`
    update jobs set status = 'running', tries = tries + 1, stage = 0
    where id = (select id from jobs where status = 'waiting' and run_after <= now() and kind in ('discover','first_report','sync_changes','submit_sitemap','profile','run_now','business_draft','ai_questions','ai_check','backlinks') order by id for update skip locked limit 1)
    returning id, kind, payload, status, tries, run_after as "runAfter", error, stage, created_at as "createdAt"`);
  return rows[0] ?? null;
}

/**
 * One worker runs at a time, so at start any owner-button job still marked running was cut off by a restart.
 * It fails with plain words so the page stops waiting; the owner presses the button again.
 */
export async function failOrphanJobs(db: Db) {
  const rows = await db.update(jobs).set({ status: "failed", error: "The worker stopped while this job ran" })
    .where(and(eq(jobs.status, "running"), sql`${jobs.kind} in ('business_draft','ai_questions','ai_check','backlinks')`)).returning({ id: jobs.id });
  if (rows.length) log("warn", `jobs: ${rows.length} cut off by a restart, marked failed`);
}

async function run(db: Db, google: Google, gh: GitHub | null, biz: Business | null, job: Job) {
  if (job.kind === "business_draft") {
    // A Business tab button. Never tried again by itself: the owner is waiting on the page, so a failure shows at once
    // with its reason, and they press the button again.
    try { await runBusinessDraft(db, job.id, job.payload as BusinessPayload); }
    catch (e) { throw new NoRetry((e as Error).message); }
    return;
  }
  if (job.kind === "ai_questions" || job.kind === "ai_check" || job.kind === "backlinks") {
    // The owner's buttons on AI answers, Backlinks and the client's settings. Never tried again by itself: each try can cost money.
    const { clientId } = job.payload as { clientId: string };
    try {
      if (job.kind === "ai_questions") { log("info", `AI questions: Claude added ${await proposeQuestions(db, clientId)}`); return; }
      const d = dataForSeo();
      if (!d) throw new Error("DataForSEO is not set up on the worker");
      const [client] = await db.select().from(clients).where(eq(clients.id, clientId));
      if (!client) return;
      const day = wallClock(new Date(), (await loadSettings(db)).timeZone).day;
      // The page shows "3 of 17 questions" from this. Best effort: a missed update never stops the check.
      const progress = (done: number, all: number) => { db.update(jobs).set({ payload: sql`${jobs.payload} || ${JSON.stringify({ progress: { done, all } })}::jsonb` }).where(eq(jobs.id, job.id)).catch(() => {}); };
      if (job.kind === "ai_check") await checkAiAnswers(db, d, client, day, progress);
      else await checkBacklinks(db, d, client, day);
    } catch (e) { throw new NoRetry((e as Error).message); }
    return;
  }
  if (job.kind === "run_now") {
    // The owner's "Run now": the whole morning run, at once, even if it already ran today.
    const s = await loadSettings(db);
    const day = wallClock(new Date(), s.timeZone).day;
    log("info", "run now: the daily check started by the owner");
    await collectAll(db, google, day, true);
    await refreshProfiles(db, biz, day, true);
    await checkAllSites(db);
    if (gh) { await discoverRepos(db, gh); await changesAll(db, gh, s.timeZone); }
    await markFirstReports(db, day);
    log("info", "run now: done");
    return;
  }
  if (job.kind === "profile") {
    const { clientId } = job.payload as { clientId: string };
    const [client] = await db.select().from(clients).where(eq(clients.id, clientId));
    if (!client?.gbpLocation) return;
    if (!biz) throw new NoRetry("Google Business Profile is not connected: run pnpm google:connect --business, then put the token on the worker");
    const s = await loadSettings(db);
    const p = await refreshProfile(db, biz, client, wallClock(new Date(), s.timeZone).day);
    log("info", `${client.name}: Business Profile read${p?.errors.length ? " in part" : ""}`);
    return;
  }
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
    await discoverProfiles(db, biz);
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
export async function drainJobs(db: Db, google: Google, gh: GitHub | null, biz: Business | null) {
  for (let job = await claimJob(db); job; job = await claimJob(db)) {
    try {
      await run(db, google, gh, biz, job);
      await db.update(jobs).set({ status: "done", error: null }).where(eq(jobs.id, job.id));
      await writeLog(db, (job.payload as { clientId?: string }).clientId, describeJob(job.kind, "done", null));
    } catch (e) {
      const message = (e as Error).message.slice(0, 500);
      const again = job.tries < 3 && !(e instanceof NoRetry);
      await db.update(jobs).set({ status: again ? "waiting" : "failed", error: message, runAfter: sql`now() + interval '5 minutes'` }).where(eq(jobs.id, job.id));
      if (!again) await writeLog(db, (job.payload as { clientId?: string }).clientId, describeJob(job.kind, "failed", message));
      log("error", `job ${job.id} (${job.kind}) failed: ${message}`);
    }
  }
}
