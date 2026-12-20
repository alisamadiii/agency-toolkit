import "server-only";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiChecks, aiQuestions, backlinkChanges, backlinkChecks, clientDetails, jobs, paidCalls } from "@/db/schema";
import { aiSummary, type CheckRow, type Engine, type Result, type StoredAiReady } from "./ai-answers";
import type { DeadTarget, TopSite } from "./backlinks";
import { shiftDay } from "./dates";
import type { Details } from "./listings";
import { fixerChecks, type LocalFound } from "./local-seo";
import { latestCheck } from "./data";
import { jobProblem } from "./job-words";

/** Is one of the owner's buttons (Check now, Suggest questions) still running for this client? */
export async function busyJobs(clientId: string) {
  const rows = await db.select({ kind: jobs.kind, status: jobs.status, createdAt: jobs.createdAt }).from(jobs)
    .where(and(inArray(jobs.kind, ["ai_questions", "ai_check", "backlinks"]), sql`${jobs.status} in ('waiting','running')`, sql`${jobs.payload}->>'clientId' = ${clientId}`));
  const kinds = new Set(rows.map((r) => r.kind));
  // A job still waiting after a minute means no worker is taking jobs (it is stopped, or busy with the morning run).
  const stuck = new Set(rows.filter((r) => r.status === "waiting" && Date.now() - r.createdAt.getTime() > 60_000).map((r) => r.kind));
  return Object.assign(kinds, { stuck });
}

/** The owner's last button of this kind, when it failed: in plain words, never the service's own error text. */
export async function lastFailure(clientId: string, kind: string) {
  const [j] = await db.select({ status: jobs.status, error: jobs.error }).from(jobs)
    .where(and(eq(jobs.kind, kind), sql`${jobs.payload}->>'clientId' = ${clientId}`, sql`${jobs.status} in ('done','failed')`)).orderBy(desc(jobs.id)).limit(1);
  return j?.status === "failed" ? jobProblem(j.error) : null;
}

/** While an AI check runs: how many questions have answers so far, out of how many. The worker writes it to the job. */
export async function aiProgress(clientId: string) {
  const [j] = await db.select({ payload: jobs.payload }).from(jobs)
    .where(and(eq(jobs.kind, "ai_check"), eq(jobs.status, "running"), sql`${jobs.payload}->>'clientId' = ${clientId}`)).limit(1);
  const p = (j?.payload as { progress?: { done: number; all: number } } | undefined)?.progress;
  return p ?? null;
}

export async function questionsFor(clientId: string) {
  return db.select().from(aiQuestions).where(eq(aiQuestions.clientId, clientId)).orderBy(desc(aiQuestions.approved), aiQuestions.id);
}

/** Visibility > AI answers: the latest Monday's answers, the one about a month before, and the free checks. */
export async function aiFor(clientId: string) {
  const [[latest], check, [details]] = await Promise.all([
    db.select({ on: aiChecks.checkedOn }).from(aiChecks).innerJoin(aiQuestions, eq(aiQuestions.id, aiChecks.questionId))
      .where(eq(aiQuestions.clientId, clientId)).orderBy(desc(aiChecks.checkedOn)).limit(1),
    latestCheck(clientId),
    db.select().from(clientDetails).where(eq(clientDetails.clientId, clientId)),
  ]);
  const stored = (check as { aiReady?: StoredAiReady | null } | null)?.aiReady ?? null;
  // Same check as Local SEO's footer step: the site's footer carries the name and phone saved for the business.
  const nap = check?.local && details ? fixerChecks(check.local as LocalFound, { name: details.name, phone: details.phone ?? "" } as Details).w3 : null;
  const ready = stored ? { ...stored, nap: nap ? nap.done : null } : null;
  if (!latest) return { checkedOn: null, rows: [] as CheckRow[], before: null, ready };
  const rowsOn = async (day: string) => (await db.select({ questionId: aiQuestions.id, question: aiQuestions.question, engine: aiChecks.engine, result: aiChecks.result, citedUrls: aiChecks.citedUrls, competitors: aiChecks.competitors })
    .from(aiChecks).innerJoin(aiQuestions, eq(aiQuestions.id, aiChecks.questionId))
    .where(and(eq(aiQuestions.clientId, clientId), eq(aiChecks.checkedOn, day))).orderBy(aiQuestions.id)) as (CheckRow & { engine: Engine; result: Result })[];
  const [[old], rows] = await Promise.all([
    db.select({ on: aiChecks.checkedOn }).from(aiChecks).innerJoin(aiQuestions, eq(aiQuestions.id, aiChecks.questionId))
      .where(and(eq(aiQuestions.clientId, clientId), lte(aiChecks.checkedOn, shiftDay(latest.on, -27)))).orderBy(desc(aiChecks.checkedOn)).limit(1),
    rowsOn(latest.on),
  ]);
  const before = old ? aiSummary(await rowsOn(old.on)) : null;
  return { checkedOn: latest.on, rows, before, ready };
}

/** Visibility > Backlinks: the latest check, the one about a month before, and the last 30 days of new and lost links. */
export async function backlinksFor(clientId: string) {
  const [latest] = await db.select().from(backlinkChecks).where(eq(backlinkChecks.clientId, clientId)).orderBy(desc(backlinkChecks.checkedOn)).limit(1);
  if (!latest) return null;
  const from = shiftDay(latest.checkedOn, -30);
  const [[old], changes] = await Promise.all([
    db.select({ sites: backlinkChecks.sites }).from(backlinkChecks).where(and(eq(backlinkChecks.clientId, clientId), lte(backlinkChecks.checkedOn, shiftDay(latest.checkedOn, -27)))).orderBy(desc(backlinkChecks.checkedOn)).limit(1),
    db.select().from(backlinkChanges).where(and(eq(backlinkChanges.clientId, clientId), gte(backlinkChanges.seenOn, from))).orderBy(desc(backlinkChanges.seenOn), backlinkChanges.site),
  ]);
  return { ...latest, top: latest.top as TopSite[], deadTargets: latest.deadTargets as DeadTarget[], sitesBefore: old?.sites ?? null, changes };
}

/** DataForSEO spend in the last 30 days, for Settings. */
export async function paidLast30() {
  const [r] = await db.select({ total: sql<string>`coalesce(sum(${paidCalls.cost}), 0)` }).from(paidCalls).where(sql`${paidCalls.at} > now() - interval '30 days'`);
  return Number(r?.total ?? 0);
}
