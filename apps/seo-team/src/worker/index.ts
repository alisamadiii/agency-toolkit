/**
 * The worker: the only process with Google secrets. It runs the morning schedule and the jobs the web app adds.
 *   pnpm worker                    run forever
 *   pnpm collect:now [--force]     collect every client once for today and stop
 */
import { db, sql } from "@/db";
import { wallClock } from "@/lib/dates";
import { googleFromEnv, type Google } from "./google/api";
import { changesAll, claudeCheck } from "./changes";
import { discoverRepos, setConnection } from "./discover";
import { githubFromEnv } from "./github";
import { drainJobs } from "./jobs";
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
const args = process.argv.slice(2);

async function once() {
  const s = await loadSettings(db);
  const day = wallClock(new Date(), s.timeZone).day;
  await collectAll(db, google, day, args.includes("--force"));
  await discoverRepos(db, gh);
  if (gh) await changesAll(db, gh, s.timeZone);
  await markFirstReports(db, day); // a manual run counts as the first report
  await sql.end();
}

async function forever() {
  log("info", "worker started");
  await discoverRepos(db, gh);
  void claudeCheck(db, setConnection);
  let stopping = false;
  const stop = () => { stopping = true; log("info", "worker stopping"); };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  let lastMinute = -1, busyMorning = false;
  while (!stopping) {
    try { await drainJobs(db, google, gh); } catch (e) { log("error", `jobs: ${(e as Error).message}`); }
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== lastMinute && !busyMorning) {
      lastMinute = minute;
      busyMorning = true;
      // The morning run is long; jobs keep moving while it works.
      morningTick(db, google, gh).catch((e) => log("error", `morning: ${(e as Error).message}`)).finally(() => (busyMorning = false));
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  await sql.end({ timeout: 5 });
}

(args.includes("--collect-now") ? once() : forever()).catch((e) => {
  log("error", (e as Error).message);
  process.exit(1);
});
