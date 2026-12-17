/** Matching Search Console properties and Analytics properties to one website, by domain name. */
export type GoogleSite = { kind: "gsc" | "ga"; id: string; name: string; url: string | null };
export type Found = { domain: string; name: string; gsc: GoogleSite[]; ga: GoogleSite[] };

/** "sc-domain:www.Example.com", "https://www.example.com/" and "example.com" all give "example.com". */
export function domainOf(value: string): string | null {
  let v = value.trim().toLowerCase();
  if (!v) return null;
  if (v.startsWith("sc-domain:")) v = v.slice(10);
  else {
    try { v = new URL(v.includes("://") ? v : `https://${v}`).hostname; } catch { return null; }
  }
  v = v.replace(/^www\./, "").replace(/\.$/, "");
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(v) ? v : null;
}

export const isWholeDomainProperty = (id: string) => id.startsWith("sc-domain:");

/** "Harbor Plumbing website" or "Harbor Plumbing - GA4" becomes "Harbor Plumbing". */
export const cleanName = (name: string) =>
  name.replace(/\s*[-–|:]?\s*(ga4|google analytics|analytics|website|web site|site|web)\s*$/i, "").trim() || name.trim();

/** One entry per domain, whole-domain properties first. Domains already added are left out. */
export function pairSites(sites: GoogleSite[], taken: string[]): Found[] {
  const skip = new Set(taken.map(domainOf).filter(Boolean));
  const out = new Map<string, Found>();
  for (const s of sites) {
    const d = domainOf(s.kind === "gsc" ? s.id : s.url ?? "");
    if (!d || skip.has(d)) continue;
    const f = out.get(d) ?? { domain: d, name: "", gsc: [], ga: [] };
    f[s.kind].push(s);
    out.set(d, f);
  }
  for (const f of out.values()) {
    f.gsc.sort((a, b) => Number(isWholeDomainProperty(b.id)) - Number(isWholeDomainProperty(a.id)) || a.id.localeCompare(b.id));
    f.name = f.ga[0] ? cleanName(f.ga[0].name) : f.domain;
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** "harborplumbing.com (whole domain)" or "https://www.harborplumbing.com/ (one address)". */
export const propertyLabel = (id: string) =>
  isWholeDomainProperty(id) ? `${id.slice(10)} (whole domain)` : `${id} (one address)`;

export type AddNote = { text: string; tone: "green" | "amber" | "grey" };

/** The line under the dropdowns in Add a client. */
export function addNote(gsc: string | null, ga: string | null): AddNote {
  if (!gsc && !ga) return { text: "! Choose at least one so the team has something to read.", tone: "amber" };
  if (!ga) return { text: "! Without Analytics, Pulse has no visitor numbers for this client.", tone: "amber" };
  if (!gsc) return { text: "! Without Search Console, Scout has no search numbers for this client.", tone: "amber" };
  if (!isWholeDomainProperty(gsc)) return { text: "! This covers one address only, with or without www. A whole domain property never misses visitors.", tone: "amber" };
  return { text: "✓ Both are connected.", tone: "green" };
}

const origin = (u: string) => { try { const x = new URL(u); return `${x.protocol}//${x.host}`; } catch { return null; } };

/**
 * A one-address property that no longer matches where the home page ends up: the numbers are wrong, not low.
 * Returns the address the site really uses, or null when all is well.
 */
export function propertyMismatch(property: string | null, homeUrl: string | null): string | null {
  if (!property || !homeUrl || isWholeDomainProperty(property)) return null;
  const a = origin(property), b = origin(homeUrl);
  return a && b && a !== b ? `${b}/` : null;
}

/** The property to switch to: the whole domain if it is there, else the one-address property that matches the live site. */
export function betterProperty(gscIds: string[], domain: string, homeUrl: string | null): string | null {
  const whole = gscIds.find((id) => id === `sc-domain:${domain}`);
  if (whole) return whole;
  const live = homeUrl ? origin(homeUrl) : null;
  return gscIds.find((id) => !isWholeDomainProperty(id) && origin(id) === live) ?? null;
}
