/**
 * Builds the Log tab's rows from what the worker and the owner did, in plain words. Google's own error text and
 * Claude's raw answer only ever go in `raw`, which the page never renders. See lib/log-words.ts for the sentences.
 */
import { shortDay } from "./dates";
import { areaLabels, describeFixer, describeGoogleFailures, type GoogleFailure, type LogEntry } from "./log-words";

export type LogDetails = {
  summary?: string; tags?: string[]; check?: string | null; steps?: string[]; steps_head?: string;
  link?: { text: string; url: string }; files?: { what: string; size?: string }[]; took_ms?: number;
};
export type LogRow = { kind: LogEntry["kind"]; agent: LogEntry["agent"] | null; title: string; sub: string | null; details: LogDetails; raw: unknown };

export function toRow(e: LogEntry, extra: LogDetails = {}): LogRow {
  const details: LogDetails = { ...extra };
  if (e.steps?.length) details.steps = e.steps;
  if (e.stepsHead) details.steps_head = e.stepsHead;
  if (e.link) details.link = e.link;
  return { kind: e.kind, agent: e.agent ?? null, title: e.title, sub: e.sub ?? null, details, raw: e.raw ?? null };
}

/** Which Google API each part of a Business Profile read uses (worker/google/business.ts snapshot parts). */
const PART_SERVICE: Record<string, string> = {
  details: "mybusinessbusinessinformation.googleapis.com", verification: "mybusinessverifications.googleapis.com",
  performance: "businessprofileperformance.googleapis.com", actions: "mybusinessplaceactions.googleapis.com",
  photos: "mybusiness.googleapis.com", posts: "mybusiness.googleapis.com", reviews: "mybusiness.googleapis.com",
};
const API_SERVICE: [RegExp, string][] = [
  [/Business Profile Performance API/i, "businessprofileperformance.googleapis.com"],
  [/Place Actions API/i, "mybusinessplaceactions.googleapis.com"],
  [/Verifications API/i, "mybusinessverifications.googleapis.com"],
  [/Business Information API/i, "mybusinessbusinessinformation.googleapis.com"],
  [/Search Console|webmasters|searchanalytics/i, "searchconsole.googleapis.com"],
  [/Analytics/i, "analyticsdata.googleapis.com"],
];

function reasonOf(text: string): string {
  if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project|not switched on/i.test(text)) return "SERVICE_DISABLED";
  if (/invalid_grant|sign-in failed|is not connected/i.test(text)) return "invalid_grant";
  if (/PERMISSION_DENIED|\b403\b|does not have (sufficient )?permission|forbidden/i.test(text)) return "PERMISSION_DENIED";
  return "other";
}

/** Turns the worker's error text into the failures `describeGoogleFailures` understands. Never shown as it is. */
export function parseGoogleFailures(text: string): GoogleFailure[] {
  const project = text.match(/project (\d{6,})/)?.[1];
  const parts = [...text.matchAll(/\b(details|verification|photos|posts|reviews|actions|performance): ([\s\S]*?)(?=\s\b(?:details|verification|photos|posts|reviews|actions|performance): |$)/g)];
  const pieces = parts.length ? parts.map((m) => ({ part: m[1]!, text: m[2]! })) : [{ part: null, text }];
  return pieces.map(({ part, text: t }) => {
    const service = (part ? PART_SERVICE[part] : API_SERVICE.find(([re]) => re.test(t))?.[1]) ?? "unknown";
    const f: GoogleFailure = { service, reason: reasonOf(t) };
    if (project) f.project = project;
    return f;
  });
}

/** The morning read of Search Console and Analytics. */
export function describeCollect(ok: boolean, error: string | null): LogRow {
  if (ok) return toRow({ kind: "ok", agent: "scout", title: "Read the Google numbers" });
  return toRow({ ...describeGoogleFailures("Google numbers", parseGoogleFailures(error ?? ""))!, agent: "scout", raw: { error } });
}

/** The Business Profile read. A partial read is still a good run, with what was missing as a warning. */
export function describeProfile(ok: boolean, error: string | null): LogRow {
  if (ok && !error) return toRow({ kind: "ok", title: "Read the Google Business Profile" });
  return toRow({ ...describeGoogleFailures("Google Business Profile", parseGoogleFailures((error ?? "").replace(/^Partly read\.\s*/, "")))!, raw: { error } });
}

const count = (x: unknown) => (Array.isArray(x) ? x.length : 0);
export function describeSiteCheck(c: { pagesChecked: number | null; hiddenPages: unknown; brokenLinks: unknown; copies: unknown; pageIssues: unknown }): LogRow {
  const e = describeFixer({ pages: c.pagesChecked ?? 0, hidden: count(c.hiddenPages), broken: count(c.brokenLinks), copies: count(c.copies), titleIssues: count(c.pageIssues) });
  return toRow(e.kind === "warn" ? { ...e, sub: "The list and what to do are on the Website tab." } : e);
}

type Review = { summary?: string; seo_relevant?: boolean; areas?: string[]; watch?: string | null };
const TASK_WORDS: Record<string, string> = { daily: "the morning suggestions", draft: "a draft", blogs: "the blog ideas", business: "a Business tab draft" };

/** One Claude call. A saved website-change note is a team note; anything else that went wrong is a warning. */
export function describeAiCall(a: { task: string; subject: string | null; outcome: string; reason: string | null; output: unknown; ms: number | null }): LogRow | null {
  if (a.outcome === "pending" || a.task === "check") return null;
  const raw = { task: a.task, outcome: a.outcome, reason: a.reason, output: a.output };
  const what = a.task === "changes" ? `the website change of ${a.subject ? shortDay(a.subject) : "that day"}` : TASK_WORDS[a.task] ?? "a job";
  if (a.outcome === "usage_limit")
    return toRow({ kind: "warn", title: "Claude reached its usage limit", sub: `It could not write ${what}. The numbers still arrived. Notes wait until the limit resets.`, raw });
  if (a.outcome === "failed")
    return toRow({ kind: "warn", title: `Claude could not write ${what}`, sub: "The numbers still arrived. The team will try again at the next check.", raw });
  if (a.outcome === "dropped")
    return toRow({ kind: "warn", title: `Claude's note on ${what} was not used`, sub: "It did not pass the checks, so nothing was saved. The numbers are not affected.", raw });
  if (a.task === "changes") {
    const r = (a.output ?? {}) as Review;
    return toRow({ kind: "note", agent: "sunny", title: `Website change on ${a.subject ? shortDay(a.subject) : "that day"}`, raw }, {
      summary: r.summary, tags: areaLabels(r.areas ?? [], !!r.seo_relevant), check: r.watch ?? null, ...(a.ms ? { took_ms: a.ms } : {}),
    });
  }
  return toRow({ kind: "ok", title: `Claude wrote ${what}`, raw });
}

/** Jobs that belong to one client. Run now, discover and the like have no row of their own. */
export function describeJob(kind: string, status: string, error: string | null): LogRow | null {
  const raw = { kind, status, error };
  if (status !== "done" && status !== "failed") return null;
  const done = status === "done";
  if (kind === "submit_sitemap")
    return done ? toRow({ kind: "ok", agent: "scout", title: "Sent the sitemap to Google", raw })
      : toRow({ kind: "warn", agent: "scout", title: "The sitemap could not be sent", raw,
        sub: /write access/i.test(error ?? "") ? "Google needs write access for this. Run pnpm google:connect again, then put the new token in Coolify." : "Google did not take it. The sitemap Google already has still counts." });
  if (kind === "first_report")
    return done ? toRow({ kind: "ok", agent: "scout", title: "First read of the Google numbers", raw })
      : toRow({ ...describeGoogleFailures("First read", parseGoogleFailures(error ?? ""))!, agent: "scout", raw });
  if (kind === "sync_changes")
    return done ? toRow({ kind: "ok", title: "Read the website changes from GitHub", raw })
      : toRow({ kind: "warn", title: "Could not read the website changes from GitHub", sub: "The numbers are not affected. The team will try again at the next check.", raw });
  return null;
}

/** Something the owner did. */
export function describeYou(what: "approved" | "skipped" | "undone" | "ticked" | "unticked" | "published" | "discarded" | "asked", name: string): LogRow {
  const title = {
    approved: `You approved "${name}"`, skipped: `You chose Not now for "${name}"`, undone: `You undid your choice on "${name}"`,
    ticked: `You ticked "${name}"`, unticked: `You unticked "${name}"`, published: `You published "${name}"`, discarded: `You discarded "${name}"`,
    asked: `You asked Penny: "${name}"`,
  }[what];
  return toRow({ kind: "you", title });
}
