import { Ajv } from "ajv";
import { and, desc, eq, sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "@/db";
import { changeReviews, clients, commits } from "@/db/schema";
import { askClaude } from "@/lib/ask-claude";
import { changeDays, skipInReview } from "@/lib/changes";
import { unknownNumbers } from "@/lib/check-numbers";
import { wallClock } from "@/lib/dates";
import { domainOf } from "@/lib/sites";
import type { GitHub } from "./github";
import { askLogged, markOutcome } from "./ai-log";
import { log } from "./log";

type Client = typeof clients.$inferSelect;
export const FIRST_SYNC_DAYS = 182;
export const REVIEWS_PER_RUN = 10;
export const PATCH_BUDGET = 20_000; // characters of diff per change day

const PROMPT = join(process.cwd(), "prompts/changes.md");
const SCHEMA = join(process.cwd(), "schemas/changes.json");
type Review = { summary: string; seo_relevant: boolean; areas: string[]; watch: string | null };
let validate: ((x: unknown) => boolean) | null = null;
const check = (x: unknown) => (validate ??= new Ajv().compile(JSON.parse(readFileSync(SCHEMA, "utf8"))))(x);

/** Reads new commits from the linked repo. Upserts on sha, so running it twice changes nothing. */
export async function syncChanges(db: Db, gh: GitHub, client: Client, timeZone: string, now = new Date()) {
  if (!client.repo) return 0;
  const [last] = await db.select({ at: commits.at }).from(commits).where(eq(commits.clientId, client.id)).orderBy(desc(commits.at)).limit(1);
  const since = last ? new Date(last.at.getTime() - 2 * 86_400_000) : new Date(now.getTime() - FIRST_SYNC_DAYS * 86_400_000);
  const list = await gh.listCommits(client.repo, since, now);
  if (list.length) {
    await db.insert(commits)
      .values(list.map((c) => ({ clientId: client.id, sha: c.sha, at: c.at, day: wallClock(c.at, timeZone).day, title: c.title, url: c.url })))
      .onConflictDoUpdate({ target: [commits.clientId, commits.sha], set: { title: sql`excluded.title`, day: sql`excluded.day`, url: sql`excluded.url` } });
  }
  return list.length;
}

export class UsageLimit extends Error {}

/**
 * Claude puts each change day into plain words. It reads the diffs as data, with no tools and no secrets.
 * An answer with a number that is not in the input is dropped and logged; the day then shows without words.
 */
export async function reviewChanges(db: Db, gh: GitHub, client: Client, opts: { bin?: string; ask?: typeof askClaude } = {}) {
  if (!client.repo) return 0;
  const ask = opts.ask ?? askClaude;
  const rows = await db.select().from(commits).where(eq(commits.clientId, client.id));
  const done = new Map((await db.select().from(changeReviews).where(eq(changeReviews.clientId, client.id))).map((r) => [r.day, r]));
  const todo = changeDays(rows).reverse() // newest first
    .filter((d) => { const r = done.get(d.day); return !r || d.commits.some((c) => !r.reviewedShas.includes(c.sha)); })
    .slice(0, REVIEWS_PER_RUN);
  let reviewed = 0;
  for (const d of todo) {
    let budget = PATCH_BUDGET;
    const input = {
      website: domainOf(client.website),
      day: d.day,
      changes: [] as { title: string; files: { path: string; status: string; added: number; removed: number; diff: string | null }[] }[],
    };
    for (const c of d.commits) {
      const files = await gh.commitFiles(client.repo, c.sha);
      await db.update(commits).set({ files: files.map(({ path, additions, deletions }) => ({ path, additions, deletions })) })
        .where(and(eq(commits.clientId, client.id), eq(commits.sha, c.sha)));
      input.changes.push({
        title: c.title,
        files: files.slice(0, 40).map((f) => {
          const keep = !skipInReview(f.path) && f.patch ? f.patch.slice(0, Math.max(0, budget)) : null;
          if (keep) budget -= keep.length;
          return { path: f.path, status: f.status, added: f.additions, removed: f.deletions, diff: keep || null };
        }),
      });
    }

    let answer: Review | null = null, callId = 0;
    for (let attempt = 0; attempt < 2 && !answer; attempt++) {
      try {
        ({ answer, id: callId } = await askLogged<Review>(db, { clientId: client.id, task: "changes", subject: d.day }, { systemFile: PROMPT, schemaFile: SCHEMA, data: input, bin: opts.bin }, ask));
      } catch (e) {
        const m = (e as Error).message;
        if (/usage limit|rate limit|quota/i.test(m)) throw new UsageLimit(m);
        log("warn", `${client.name}: review of ${d.day} failed: ${m}`);
      }
    }
    const shas = d.commits.map((c) => c.sha);
    let words: Review = { summary: "", seo_relevant: false, areas: [], watch: null };
    if (answer && check(answer)) {
      const bad = [...unknownNumbers(answer.summary, input), ...unknownNumbers(answer.watch ?? "", input)];
      if (bad.length) {
        log("warn", `${client.name}: dropped the review of ${d.day}, it had numbers not in the input: ${bad.join(", ")}`);
        await markOutcome(db, callId, "dropped", `It had numbers not in the input: ${bad.join(", ")}`);
      } else words = answer;
    } else if (answer) {
      log("warn", `${client.name}: dropped the review of ${d.day}, it did not match the answer format`);
      await markOutcome(db, callId, "dropped", "It did not match the answer format");
    }
    if (!answer) continue; // try again next run
    await db.insert(changeReviews)
      .values({ clientId: client.id, day: d.day, summary: words.summary, seoRelevant: words.seo_relevant, areas: words.areas, watch: words.watch, reviewedShas: shas })
      .onConflictDoUpdate({ target: [changeReviews.clientId, changeReviews.day], set: { summary: words.summary, seoRelevant: words.seo_relevant, areas: words.areas, watch: words.watch, reviewedShas: shas, createdAt: new Date() } });
    if (words === answer) await markOutcome(db, callId, "saved");
    reviewed++;
  }
  return reviewed;
}

/** Sync then review every linked client. One client's failure never stops the others; a usage limit stops all reviews. */
export async function changesAll(db: Db, gh: GitHub, timeZone: string) {
  const list = (await db.select().from(clients).where(sql`${clients.archivedAt} is null and ${clients.repo} is not null`));
  let stopReviews = false;
  for (const c of list) {
    try {
      const n = await syncChanges(db, gh, c, timeZone);
      if (!stopReviews) await reviewChanges(db, gh, c);
      if (n) log("info", `${c.name}: ${n} commits read from ${c.repo}`);
    } catch (e) {
      if (e instanceof UsageLimit) { stopReviews = true; log("error", `Claude usage limit reached: reviews stop until tomorrow (${e.message})`); continue; }
      log("error", `${c.name}: website changes failed: ${(e as Error).message}`);
    }
  }
}

/** One tiny call when the worker starts, so Settings only says "Connected" after Claude really answered. */
export async function claudeCheck(db: Db, setConnection: (db: Db, name: string, ok: boolean, detail: string) => Promise<void>) {
  if (!process.env.CLAUDE_CODE_OAUTH_TOKEN) return setConnection(db, "claude", false, "Set CLAUDE_CODE_OAUTH_TOKEN on the worker");
  try {
    const { answer: r, id } = await askLogged<{ ok: boolean }>(db, { clientId: null, task: "check" }, { systemFile: join(process.cwd(), "prompts/check.md"), schemaFile: join(process.cwd(), "schemas/check.json"), data: { say: "ok" }, timeoutMs: 120_000 });
    await markOutcome(db, id, r.ok === true ? "saved" : "dropped", r.ok === true ? null : "Gave an odd answer to a test call");
    await setConnection(db, "claude", r.ok === true, r.ok ? "Answered a test call" : "Gave an odd answer to a test call");
    log("info", "claude test call ok");
  } catch (e) {
    await setConnection(db, "claude", false, `Test call failed: ${(e as Error).message.slice(0, 140)}`);
    log("error", `claude test call failed: ${(e as Error).message}`);
  }
}
