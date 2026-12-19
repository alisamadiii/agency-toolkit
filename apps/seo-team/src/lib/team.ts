import { averageRank, countTones, rankLabel } from "./rank-grid";

export type Agent = "scout" | "pulse" | "atlas" | "fixer" | "penny";
export const AGENT_NAME: Record<Agent, string> = { scout: "Scout", pulse: "Pulse", atlas: "Atlas", fixer: "Fixer", penny: "Penny" };

export const PRIORITY: Record<string, { label: string; className: string; tone: "bad" | "warn" | "muted"; order: number }> = {
  fix_now: { label: "Fix now", className: "text-bad", tone: "bad", order: 0 },
  quick_win: { label: "Quick win", className: "text-warn", tone: "warn", order: 1 },
  when_you_have_time: { label: "When you have time", className: "text-text-muted", tone: "muted", order: 2 },
};

/** "Found by Scout, written by Penny", with "Riverside Auto. " in front on pages for all clients. */
export function byLine(foundBy: string, writtenBy: string | null, client?: string) {
  const found = `Found by ${AGENT_NAME[foundBy as Agent] ?? foundBy}`;
  const line = writtenBy && writtenBy !== foundBy ? `${found}, written by ${AGENT_NAME[writtenBy as Agent] ?? writtenBy}` : found;
  return client ? `${client}. ${line}` : line;
}

/** Most urgent first, then the oldest. */
export const bySuggestionOrder = <T extends { priority: string; createdAt: Date }>(a: T, b: T) =>
  (PRIORITY[a.priority]?.order ?? 9) - (PRIORITY[b.priority]?.order ?? 9) || a.createdAt.getTime() - b.createdAt.getTime();

export type Check = { value: string; className: string };

/** Fixer's four tiles. The sign sits beside the color so color never carries meaning alone. */
export function fixerChecks(c: { hiddenPages: unknown[]; brokenLinks: unknown[]; phoneLoadSeconds: number | null; sitemapOk: boolean | null } | null) {
  const none: Check = { value: "Not checked yet", className: "text-text-muted" };
  if (!c) return { hidden: none, broken: none, speed: none, sitemap: none };
  const count = (n: number, one: string, many: string): Check =>
    n === 0 ? { value: "✓ None", className: "text-good" } : { value: `✕ ${n} ${n === 1 ? one : many}`, className: "text-bad" };
  const s = c.phoneLoadSeconds;
  return {
    hidden: count(c.hiddenPages.length, "page", "pages"),
    broken: count(c.brokenLinks.length, "link", "links"),
    // Google calls a largest paint of 2.5 seconds or less good.
    speed: s === null ? none : s <= 2.5 ? { value: `✓ ${s.toFixed(1)} sec`, className: "text-good" } : { value: `! ${s.toFixed(1)} sec`, className: "text-warn" },
    sitemap: c.sitemapOk === null ? none : c.sitemapOk ? { value: "✓ Working", className: "text-good" } : { value: "✕ Not found", className: "text-bad" },
  };
}

/** Fixer's lead, from the checks only. */
export function fixerSentence(c: { hiddenPages: unknown[]; brokenLinks: unknown[]; phoneLoadSeconds: number | null; sitemapOk: boolean | null; copies?: { url: string }[]; pageIssues?: { url: string }[] } | null) {
  if (!c) return "Fixer checks every page in the sitemap each morning. The first check has not run yet.";
  const parts: string[] = [];
  const copies = c.copies ?? [];
  if (copies.length) parts.push(copies.length === 1 ? `an old copy of the site is still live at ${new URL(copies[0].url).host}` : `${copies.length} old copies of the site are still live`);
  const h = c.hiddenPages.length, b = c.brokenLinks.length;
  if (h) parts.push(h === 1 ? "one page is hidden from Google" : `${h} pages are hidden from Google`);
  if (b) parts.push(b === 1 ? "one link is broken" : `${b} links are broken`);
  if (c.phoneLoadSeconds !== null && c.phoneLoadSeconds > 2.5) parts.push("the home page loads slowly");
  if (c.sitemapOk === false) parts.push("the sitemap is missing");
  const titled = new Set((c.pageIssues ?? []).map((p) => p.url)).size;
  if (titled) parts.push(titled === 1 ? "one page has a title or heading to fix" : `${titled} pages have a title or heading to fix`);
  if (!parts.length) return "Every page Google should see is working.";
  const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

/** Atlas: this week's average against last week's. Under 0.3 is "No change". A lower spot is better. */
export function spotMove(now: number, before: number | null): { text: string; className: string } {
  if (before === null) return { text: "First check", className: "text-text-muted" };
  const d = +(now - before).toFixed(1);
  if (Math.abs(d) < 0.3) return { text: "No change", className: "text-text-muted" };
  return d < 0 ? { text: `↑ ${Math.abs(d).toFixed(1)} better`, className: "text-good" } : { text: `↓ ${d.toFixed(1)} worse`, className: "text-bad" };
}

/** Atlas's lead: "Riverside Auto is in the top 3 on Google Maps at 2 of 25 spots for "brake repair near me"." */
export function atlasSentence(name: string, phrase: string, ranks: number[]) {
  const n = countTones(ranks);
  if (n.top) return `${name} is in the top 3 on Google Maps at ${n.top} of ${ranks.length} spots for "${phrase}".`;
  const best = Math.min(...ranks);
  return best > 20
    ? `${name} is not in the first 20 on Google Maps anywhere nearby for "${phrase}".`
    : `${name} is not in the top 3 on Google Maps for "${phrase}". Its best spot is ${rankLabel(best)}, and the average is ${averageRank(ranks)}.`;
}

export const DRAFT_KIND: Record<string, string> = { site_fix: "Website fix", title: "New title", page: "New page", blog_post: "Blog post" };

/** "3 drafts are ready to read. Nothing is live yet." */
export function draftsSentence(ready: number) {
  if (ready === 0) return "Nothing to read right now. When you approve a suggestion, its draft shows up here.";
  return `${ready === 1 ? "1 draft is" : `${ready} drafts are`} ready to read. Nothing is live yet.`;
}

/** Penny's lead, from what is waiting. */
export function pennySentence(drafts: number, idea: boolean) {
  const d = drafts === 0 ? "" : drafts === 1 ? "One draft" : `${drafts} drafts`;
  if (d && idea) return `${d} and a new blog idea are ready for you to read.`;
  if (d) return `${d} ${drafts === 1 ? "is" : "are"} ready for you to read.`;
  if (idea) return "A new blog idea is ready for you to read.";
  return "Penny writes titles, pages and blog posts when you approve a suggestion.";
}

/** "brakeshop.example › oil-change", the way Google shows an address. */
export function resultPath(url: string) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    return [u.hostname.replace(/^www\./, ""), ...parts].join(" › ");
  } catch { return url; }
}
