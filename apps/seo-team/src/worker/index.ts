/**
 * The worker: the only process with Google secrets. It runs the morning schedule and the jobs the web app adds.
 *   pnpm worker                    run forever
 *   pnpm collect:now [--force]     collect every client once for today and stop
 */
import { hash } from "@node-rs/argon2";
import { db, sql } from "@/db";
import { settings } from "@/db/schema";
import { wallClock } from "@/lib/dates";
import { googleFromEnv, type Google } from "./google/api";
import { changesAll, claudeCheck } from "./changes";
import { backfillLog } from "./log-entry";
import { discoverRepos, setConnection } from "./discover";
import { githubFromEnv } from "./github";
import { businessFromEnv } from "./google/business";
import { discoverProfiles, refreshProfiles } from "./profile";
import { activeClients } from "./collect";
import { refreshSitemaps } from "./sitemaps";
import { drainJobs, failOrphanJobs } from "./jobs";
import { dataForSeoCheck } from "./weekly";
import { log } from "./log";
import { collectAll, loadSettings, markFirstReports, morningTick } from "./morning";

let google: Google;
try {
  google = googleFromEnv();
} catch (e) {
  // Stay up so the container is not restarted in a loop. Nothing is collected until Google is connected.
  log("error", (e as Error).message);
  await setConnection(db, "google", false, "Run pnpm google:connect, then put the three Google values on the worker").catch(() => {});
  setInterval(() => log("warn", "waiting: Google is not connected"), 3_600_000);
  await new Promise(() => {});
}
const gh = githubFromEnv();
const biz = businessFromEnv();
const args = process.argv.slice(2);

async function once() {
  const s = await loadSettings(db);
  const day = wallClock(new Date(), s.timeZone).day;
  await collectAll(db, google, day, args.includes("--force"));
  await discoverRepos(db, gh);
  await refreshProfiles(db, biz, day);
  if (gh) await changesAll(db, gh, s.timeZone);
  await markFirstReports(db, day); // a manual run counts as the first report
  await sql.end();
}

/**
 * First deploy only: with no password stored yet, INITIAL_PASSWORD becomes the owner password (Argon2id).
 * Once a password exists this does nothing, so the setting can stay or go. The password is never logged.
 */
async function initialPassword() {
  const pw = process.env.INITIAL_PASSWORD;
  const [row] = await db.select({ x: settings.onlyRow }).from(settings).limit(1);
  if (row || !pw) return;
  if (pw.length < 12) return log("error", "INITIAL_PASSWORD needs at least 12 characters; no password was set");
  await db.insert(settings).values({ passwordHash: await hash(pw, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 }) }).onConflictDoNothing();
  log("info", "owner password set from INITIAL_PASSWORD");
}

async function forever() {
  log("info", "worker started");
  await initialPassword();
  await discoverRepos(db, gh);
  await discoverProfiles(db, biz);
  await failOrphanJobs(db);
  void claudeCheck(db, setConnection);
  void dataForSeoCheck(db);
  void backfillLog(db).then((n) => n && log("info", `Log tab: wrote ${n} rows from earlier work`)).catch((e) => log("warn", `could not fill the Log tab: ${(e as Error).message}`));
  // Sitemap status is cheap to read: refresh it at start so Scout never shows an old answer.
  for (const c of await activeClients(db)) await refreshSitemaps(db, google, c).catch(() => {});
  let stopping = false;
  const stop = () => { stopping = true; log("info", "worker stopping"); };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  let lastMinute = -1, busyMorning = false;
  while (!stopping) {
    try { await drainJobs(db, google, gh, biz); } catch (e) { log("error", `jobs: ${(e as Error).message}`); }
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== lastMinute && !busyMorning) {
      lastMinute = minute;
      busyMorning = true;
      // The morning run is long; jobs keep moving while it works.
      morningTick(db, google, gh, biz).catch((e) => log("error", `morning: ${(e as Error).message}`)).finally(() => (busyMorning = false));
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  await sql.end({ timeout: 5 });
}

(args.includes("--collect-now") ? once() : forever()).catch((e) => {
  log("error", (e as Error).message);
  process.exit(1);
});
