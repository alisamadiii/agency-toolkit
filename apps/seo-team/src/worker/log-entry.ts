import { and, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { aiCalls, jobs, logEntries, runs, siteChecks } from "@/db/schema";
import { describeAiCall, describeCollect, describeJob, describeProfile, describeSiteCheck, type LogRow } from "@/lib/log-rows";
import { log } from "./log";

const KEEP_DAYS = 90;

/** Writes one Log tab row. Best effort: a log row never fails the work it describes. */
export async function writeLog(db: Db, clientId: string | null | undefined, row: LogRow | null, opts: { at?: Date; runId?: number } = {}) {
  if (!clientId || !row) return;
  try {
    await db.insert(logEntries).values({
      clientId, kind: row.kind, agent: row.agent, title: row.title, sub: row.sub, details: row.details,
      raw: row.raw ?? null, runId: opts.runId ?? null, ...(opts.at ? { at: opts.at } : {}),
    });
  } catch (e) {
    log("warn", `could not write a log row: ${(e as Error).message}`);
  }
}

/** The Log tab keeps 90 days. */
export async function trimLog(db: Db) {
  await db.delete(logEntries).where(lt(logEntries.at, sql`now() - ${`${KEEP_DAYS} days`}::interval`));
}

/**
 * Once, when the Log tab is new: builds its rows from what the worker already recorded (runs, Fixer checks, Claude
 * calls and client jobs), so the first look is not empty. Does nothing when the table already has rows.
 */
export async function backfillLog(db: Db) {
  const [any] = await db.select({ id: logEntries.id }).from(logEntries).limit(1);
  if (any) return 0;
  const since = sql`now() - ${`${KEEP_DAYS} days`}::interval`;
  const [rs, checks, ai, js] = await Promise.all([
    db.select().from(runs).where(and(gte(runs.startedAt, since), isNotNull(runs.ok), isNotNull(runs.clientId))),
    db.select().from(siteChecks).where(gte(siteChecks.checkedAt, since)),
    db.select().from(aiCalls).where(and(gte(aiCalls.startedAt, since), isNotNull(aiCalls.clientId))),
    db.select().from(jobs).where(and(gte(jobs.createdAt, since), sql`${jobs.payload}->>'clientId' is not null`)),
  ]);
  let n = 0;
  const put = async (clientId: string | null, row: LogRow | null, at: Date, runId?: number) => { if (clientId && row) { await writeLog(db, clientId, row, { at, runId }); n++; } };
  for (const r of rs) await put(r.clientId, r.job === "collect" ? describeCollect(!!r.ok, r.error) : r.job === "profile" ? describeProfile(!!r.ok, r.error) : null, r.endedAt ?? r.startedAt, r.id);
  for (const c of checks) await put(c.clientId, describeSiteCheck(c), c.checkedAt);
  for (const a of ai) await put(a.clientId, describeAiCall(a), a.startedAt);
  for (const j of js) await put((j.payload as { clientId?: string }).clientId ?? null, describeJob(j.kind, j.status, j.error), j.createdAt);
  return n;
}

/** The row for a finished run, written by collect and the Business Profile read. */
export async function logRun(db: Db, runId: number) {
  const [r] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!r?.clientId || r.ok === null) return;
  await writeLog(db, r.clientId, r.job === "collect" ? describeCollect(r.ok, r.error) : r.job === "profile" ? describeProfile(r.ok, r.error) : null, { runId });
}
