/** Visibility > Backlinks (design spec 7d). Only what the page shows: no domain or spam scores, they are guesses. */

export type TopSite = { site: string; links: number; counts: boolean; since: string | null };
export type DeadTarget = { path: string; sites: number; to: string | null };
export type Change = { site: string; target: string; counts: boolean };

const pathOf = (u: string) => { try { return new URL(u).pathname.replace(/\/+$/, "") || "/"; } catch { return null; } };
const day = (s: string | null | undefined) => (s ? s.slice(0, 10) : null);
const site = (d: string) => d.toLowerCase().replace(/^www\./, "");

type RefDomain = { domain?: string; backlinks?: number; first_seen?: string | null; referring_pages?: number; referring_pages_nofollow?: number };
/** Sites with the most links. A site counts for Google when at least one of its pages links without nofollow. */
export function topSites(items: RefDomain[], limit = 10): TopSite[] {
  return items.filter((i) => i.domain).slice(0, limit).map((i) => ({
    site: site(i.domain!), links: i.backlinks ?? 0, since: day(i.first_seen),
    counts: (i.referring_pages ?? 0) > (i.referring_pages_nofollow ?? 0),
  }));
}

type Link = { domain_from?: string; url_to?: string; dofollow?: boolean };
/** New or lost links, one row per site (its first link), the address it points at as a path. */
export function changesOf(items: Link[]): Change[] {
  const out = new Map<string, Change>();
  for (const i of items) {
    if (!i.domain_from || !i.url_to) continue;
    const s = site(i.domain_from), target = pathOf(i.url_to);
    if (!target) continue;
    const had = out.get(s);
    if (!had) out.set(s, { site: s, target, counts: !!i.dofollow });
    else if (i.dofollow) had.counts = true;
  }
  return [...out.values()];
}

const words = (p: string) => new Set(p.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));

/** The live page most like a dead address, by shared words ("/brakes-old" → "/brake-repair" only if a word matches). */
export function bestRedirect(dead: string, live: string[]): string | null {
  const want = words(dead);
  let best: { path: string; score: number } | null = null;
  for (const p of live) {
    if (p === dead) continue;
    const have = words(p);
    let score = 0;
    for (const w of want) if (have.has(w) || [...have].some((h) => h.startsWith(w.slice(0, 5)) && w.length >= 5)) score++;
    if (score > 0 && (!best || score > best.score || (score === best.score && p.length < best.path.length))) best = { path: p, score };
  }
  return best?.path ?? null;
}

/** Links to pages that answer 404, grouped by address, the most-linked first, each with the page to send it to. */
export function deadTargets(items: Link[], live: string[]): DeadTarget[] {
  const by = new Map<string, Set<string>>();
  for (const i of items) {
    const p = i.url_to ? pathOf(i.url_to) : null;
    if (!p || !i.domain_from) continue;
    if (!by.has(p)) by.set(p, new Set());
    by.get(p)!.add(site(i.domain_from));
  }
  return [...by].map(([path, s]) => ({ path, sites: s.size, to: bestRedirect(path, live) })).sort((a, b) => b.sites - a.sites || a.path.localeCompare(b.path));
}
