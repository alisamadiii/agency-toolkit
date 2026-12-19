/**
 * Turns raw results into the plain sentences on the Log tab. The Log never shows JSON, stack traces or Google's
 * own error text. Those go in `raw`, which only "Copy raw data" reaches.
 */
export type LogKind = "ok" | "warn" | "note" | "you";
export type LogEntry = {
  kind: LogKind; title: string; sub?: string; agent?: "sunny" | "scout" | "pulse" | "atlas" | "penny" | "fixer";
  steps?: string[]; stepsHead?: string; link?: { text: string; url: string }; times?: number; raw?: unknown;
};

/** Google API names as they appear in "SERVICE_DISABLED" errors, and what each one is for, in plain words. */
const GOOGLE_APIS: Record<string, { name: string; gives: string }> = {
  "businessprofileperformance.googleapis.com": { name: "Business Profile Performance API", gives: "views and calls" },
  "mybusinessplaceactions.googleapis.com": { name: "My Business Place Actions API", gives: "booking and order links" },
  "mybusinessverifications.googleapis.com": { name: "My Business Verifications API", gives: "whether the profile is verified" },
  "mybusinessbusinessinformation.googleapis.com": { name: "My Business Business Information API", gives: "name, hours and categories" },
  "searchconsole.googleapis.com": { name: "Search Console API", gives: "Google clicks and searches" },
  "analyticsdata.googleapis.com": { name: "Google Analytics Data API", gives: "visitors" },
};

/** One failed part of a Google read: the API's host and the reason Google gave. */
export type GoogleFailure = { service: string; reason: string; project?: string };

export function describeGoogleFailures(what: string, failures: GoogleFailure[]): LogEntry | null {
  if (!failures.length) return null;
  const off = failures.filter((f) => f.reason === "SERVICE_DISABLED" || f.reason === "accessNotConfigured");
  if (off.length === failures.length) {
    const apis = [...new Set(off.map((f) => f.service))];
    const known = apis.map((a) => GOOGLE_APIS[a] ?? { name: a, gives: "some data" });
    const project = off.find((f) => f.project)?.project;
    return {
      kind: "warn",
      title: `${what}: ${apis.length === 1 ? "1 Google feature is" : `${apis.length} Google features are`} switched off`,
      sub: `${list(known.map((k) => k.gives))} could not be read. Everything else was read.`,
      stepsHead: project ? `Turn these on in Google Cloud, project ${project}:` : "Turn these on in Google Cloud:",
      steps: known.map((k) => k.name),
      link: { text: "Open Google Cloud", url: `https://console.cloud.google.com/apis/library${project ? `?project=${encodeURIComponent(project)}` : ""}` },
      raw: failures,
    };
  }
  if (failures.some((f) => f.reason === "PERMISSION_DENIED" || f.reason === "forbidden"))
    return { kind: "warn", title: `${what}: your Google account has no access to this one`, sub: "Ask the owner to add a@alisamadii.com as a manager, then press Run now.", raw: failures };
  if (failures.some((f) => f.reason === "invalid_grant"))
    return { kind: "warn", title: "Google sign-in expired", sub: "Run pnpm google:connect on your computer and paste the new token into Coolify.", raw: failures };
  return { kind: "warn", title: `${what}: Google did not answer`, sub: "The team will try again tomorrow morning. Nothing to do unless it keeps happening.", raw: failures };
}

export type FixerResult = { pages: number; hidden: number; broken: number; copies: number; titleIssues: number };
export function describeFixer(r: FixerResult): LogEntry {
  const found = [n(r.hidden, "hidden page"), n(r.broken, "broken link"), n(r.copies, "copied page"), n(r.titleIssues, "title problem")].filter(Boolean) as string[];
  return found.length
    ? { kind: "warn", agent: "fixer", title: `Fixer checked ${r.pages} pages and found ${list(found)}`, raw: r }
    : { kind: "ok", agent: "fixer", title: `Fixer checked ${r.pages} pages. All good.`, raw: r };
}

/** The area labels Claude returns, in the owner's words. Unknown ones are dropped, not shown raw. */
const AREAS: Record<string, string> = {
  content: "Content", schema: "Business details in the code", design: "Design", hours: "Hours", speed: "Speed", links: "Links",
  // Added: the other areas the website-changes answer can name (schemas/changes.json).
  title: "Page titles", description: "Search descriptions", robots: "What Google may read", redirects: "Redirects",
};
export const areaLabels = (areas: string[], seo: boolean) => [...areas.map((a) => AREAS[a]).filter(Boolean), ...(seo ? ["Affects SEO"] : [])] as string[];

/** Rows that say the same thing on the same day become one, with "ran 2 times, same result". */
export function groupRepeats(rows: LogEntry[]): LogEntry[] {
  const out: LogEntry[] = [];
  for (const r of rows) {
    const same = out.find((o) => o.title === r.title && o.kind === r.kind && o.kind !== "note");
    if (same) same.times = (same.times ?? 1) + 1;
    else out.push({ ...r });
  }
  return out;
}

const n = (k: number, word: string) => (k ? `${k} ${word}${k === 1 ? "" : "s"}` : null);
const list = (xs: string[]) => {
  const s = xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
};
