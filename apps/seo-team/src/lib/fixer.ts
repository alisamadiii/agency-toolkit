/** Fixer's rules: plain checks on a page as Google would see it. Each one has a test. */

/** Disallow rules that apply to Google: its own group if there is one, else the "*" group. */
export function robotsRules(txt: string): string[] {
  const groups: { agents: string[]; disallow: string[] }[] = [];
  let cur: { agents: string[]; disallow: string[] } | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const [key, value] = [m[1].toLowerCase(), m[2].trim()];
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], disallow: [] }));
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (key === "disallow" && cur && value) cur.disallow.push(value);
    }
  }
  const google = groups.filter((g) => g.agents.some((a) => a === "googlebot"));
  const pick = google.length ? google : groups.filter((g) => g.agents.includes("*"));
  return pick.flatMap((g) => g.disallow);
}

/** Robots.txt match with "*" and a closing "$", the way Google reads it. */
export function blockedBy(path: string, rules: string[]): string | null {
  for (const r of rules) {
    const re = new RegExp("^" + r.replace(/[.+?^${}()|[\]\\]/g, (c) => (c === "$" ? "$" : `\\${c}`)).replace(/\\\$$/, "$").replace(/\*/g, ".*"));
    if (re.test(path)) return r;
  }
  return null;
}

/** noindex from the robots meta tag (any order of attributes) or the X-Robots-Tag header. */
export function hasNoindex(html: string, header: string): boolean {
  if (/(^|,|\s)(noindex|none)(\s|,|$)/i.test(header)) return true;
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/name\s*=\s*["']?(robots|googlebot)["']?/i.test(tag) && /content\s*=\s*["'][^"']*\b(noindex|none)\b/i.test(tag)) return true;
  }
  return false;
}

export function canonicalOf(html: string, base: URL): string | null {
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/rel\s*=\s*["']?canonical/i.test(tag)) continue;
    const href = tag.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
    if (href) try { return new URL(href, base).href; } catch { return null; }
  }
  return null;
}

/** <loc> entries of a sitemap, and whether it is an index of other sitemaps. */
export function sitemapLocs(xml: string): { locs: string[]; index: boolean } {
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
  return { locs, index: /<sitemapindex\b/i.test(xml) };
}

/** Links to pages on the same host. Fragments, mail, phone and files are left out. */
export function internalLinks(html: string, base: URL): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'#][^"']*)["']/gi)) {
    let u: URL;
    try { u = new URL(m[1], base); } catch { continue; }
    if (u.host !== base.host || !/^https?:$/.test(u.protocol)) continue;
    if (/\.(png|jpe?g|gif|webp|svg|pdf|zip|mp4|ico|xml|txt)$/i.test(u.pathname)) continue;
    u.hash = "";
    out.add(u.href);
  }
  return [...out];
}

/** Old-site addresses worth a look every morning: a shop or old copy left online competes with the real site. */
export const COPY_SUBDOMAINS = ["shop", "store", "old", "order", "online", "new", "www2"];

/**
 * A live copy: another host of the same domain that answers 200, may be indexed, and does not point Google to
 * the real site with its canonical. Redirects to the real site are fine.
 */
export function isCopy(c: { status: number; finalHost: string; noindex: boolean; canonical: string | null }, mainHost: string): string | null {
  if (c.status !== 200 || c.noindex || c.finalHost === mainHost) return null;
  if (c.canonical) { try { if (new URL(c.canonical).host === mainHost) return null; } catch {} }
  return "Google can index it, and it does not point to the real site";
}
