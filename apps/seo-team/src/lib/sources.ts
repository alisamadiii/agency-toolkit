/**
 * Plain names for where visitors came from. Google Maps visits look like Google search unless the
 * Business Profile link carries a tag, so "Google Maps" only shows when the row says so.
 */
export type SourceRow = { source: string; medium: string; campaign: string; visitors: number };

const has = (s: string, ...words: string[]) => words.some((w) => s.includes(w));
const isMapsTag = (campaign: string, source: string) =>
  /\bmaps\b|gbp|google.?business|business.?profile/.test(campaign) || /maps\.google|google\.com\/maps|^maps$/.test(source);

export function sourceName({ source, medium, campaign }: Omit<SourceRow, "visitors">): string {
  const s = source.toLowerCase().trim(), m = medium.toLowerCase().trim(), c = campaign.toLowerCase().trim();
  if (s === "(direct)" || (m === "(none)" && (s === "" || s === "(not set)"))) return "Typed the address";
  if (has(m, "cpc", "ppc", "paid")) return "Ads";
  if (has(s, "google") && isMapsTag(c, s)) return "Google Maps";
  if (s === "google" || s.endsWith("google.com")) return "Google search";
  if (has(s, "bing", "yahoo", "duckduckgo", "ecosia", "brave", "yandex", "baidu")) return "Other search engines";
  if (has(s, "chatgpt", "openai", "perplexity", "claude.ai", "gemini", "copilot")) return "AI assistants";
  if (has(s, "facebook", "fb.com", "m.facebook")) return "Facebook";
  if (has(s, "instagram")) return "Instagram";
  if (has(s, "yelp")) return "Yelp";
  if (has(s, "nextdoor")) return "Nextdoor";
  if (has(s, "tiktok", "youtube", "linkedin", "pinterest", "t.co", "twitter", "x.com", "reddit")) return "Other social media";
  if (has(m, "email", "newsletter") || has(s, "mail")) return "Email";
  if (m === "referral") return "Other websites";
  return "Other";
}

/** Adds visitors by plain name, largest first. */
export function groupSources(rows: SourceRow[]): { source: string; visitors: number }[] {
  const out = new Map<string, number>();
  for (const r of rows) out.set(sourceName(r), (out.get(sourceName(r)) ?? 0) + r.visitors);
  return [...out].map(([source, visitors]) => ({ source, visitors })).filter((r) => r.visitors > 0).sort((a, b) => b.visitors - a.visitors);
}
