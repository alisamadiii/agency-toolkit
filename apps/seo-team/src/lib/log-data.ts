import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiCalls, jobs, runs, siteChecks } from "@/db/schema";
import { shortDay } from "./dates";

export type Tone = "ok" | "warn" | "bad" | "muted";
export type LogEntry = {
  at: Date;
  kind: "ai" | "job" | "run" | "fixer";
  tone: Tone;
  text: string;
  reason: string | null;
  ai?: { task: string; ms: number | null; output: unknown; input: unknown };
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const TASKS: Record<string, (subject: string | null) => string> = {
  changes: (s) => `Claude explained the website changes${s ? ` of ${shortDay(s)}` : ""}`,
  daily: () => "Claude wrote the morning report",
  draft: () => "Claude wrote a draft",
  blogs: () => "Claude picked blog ideas",
};
const OUTCOME: Record<string, [Tone, string]> = {
  saved: ["ok", "saved"], dropped: ["warn", "dropped"], failed: ["bad", "failed"], usage_limit: ["bad", "Claude usage limit reached"], pending: ["muted", "answered"],
};
const JOBS: Record<string, string> = {
  first_report: "First read of the new properties", sync_changes: "Read the website changes from GitHub", submit_sitemap: "Sent the sitemap to Google",
  profile: "Read the Google Business Profile", run_now: "You pressed Run now",
};
const RUNS: Record<string, string> = { collect: "Read the Google numbers", profile: "Read the Google Business Profile" };

/** Everything the team did for one client in the last `days` days: every Claude call and every job, newest first. */
export async function logFor(clientId: string, days = 30): Promise<LogEntry[]> {
  const since = sql`now() - ${`${days} days`}::interval`;
  const [ai, rs, checks, js] = await Promise.all([
    db.select().from(aiCalls).where(and(eq(aiCalls.clientId, clientId), gte(aiCalls.startedAt, since))).orderBy(desc(aiCalls.startedAt)).limit(300),
    db.select().from(runs).where(and(eq(runs.clientId, clientId), gte(runs.startedAt, since))).orderBy(desc(runs.startedAt)).limit(300),
    db.select().from(siteChecks).where(and(eq(siteChecks.clientId, clientId), gte(siteChecks.checkedAt, since))).orderBy(desc(siteChecks.checkedAt)).limit(100),
    db.select().from(jobs).where(and(gte(jobs.createdAt, since), sql`(${jobs.payload}->>'clientId' = ${clientId} or (${jobs.kind} = 'run_now'))`)).orderBy(desc(jobs.id)).limit(300),
  ]);
  const out: LogEntry[] = [];
  for (const a of ai) {
    const [tone, word] = OUTCOME[a.outcome] ?? ["muted", a.outcome];
    out.push({ at: a.startedAt, kind: "ai", tone, text: `${(TASKS[a.task] ?? (() => `Claude: ${a.task}`))(a.subject)}: ${word}`, reason: a.reason, ai: { task: a.task, ms: a.ms, output: a.output, input: a.input } });
  }
  for (const r of rs) {
    const name = RUNS[r.job] ?? r.job;
    out.push({ at: r.endedAt ?? r.startedAt, kind: "run", tone: r.ok === true ? (r.error ? "warn" : "ok") : r.ok === false ? "bad" : "muted", text: r.ok === null ? `${name}: started` : name, reason: r.error });
  }
  for (const c of checks) {
    const n = (x: unknown) => (Array.isArray(x) ? x.length : 0);
    const problems = n(c.hiddenPages) + n(c.brokenLinks) + n(c.copies) + n(c.pageIssues);
    out.push({
      at: c.checkedAt, kind: "fixer", tone: problems ? "warn" : "ok", reason: null,
      text: `Fixer checked ${plural(c.pagesChecked ?? 0, "page")}: ${n(c.hiddenPages)} hidden, ${plural(n(c.brokenLinks), "broken link")}, ${plural(n(c.copies), "copy", "copies")}, ${plural(n(c.pageIssues), "title or heading issue")}`,
    });
  }
  for (const j of js) {
    const name = JOBS[j.kind] ?? j.kind;
    out.push({ at: j.createdAt, kind: "job", tone: j.status === "done" ? "ok" : j.status === "failed" ? "bad" : "muted", text: j.status === "done" || j.status === "failed" ? name : `${name}: ${j.status}`, reason: j.status === "done" ? null : j.error });
  }
  return out.sort((a, b) => b.at.getTime() - a.at.getTime());
}

