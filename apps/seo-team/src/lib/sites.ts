/** Matching Search Console properties and Analytics properties to one website, by domain name. */
export type GoogleSite = { kind: "gsc" | "ga" | "gbp"; id: string; name: string; url: string | null; account?: string | null; detail?: string | null };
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
    if (s.kind === "gbp") continue; // a Business Profile alone is not a website to add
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

export type PropertyOption = { id: string; label: string; exact: boolean };
export type PropertyGroups = { matches: PropertyOption[]; others: PropertyOption[] };

const gaLabel = (s: GoogleSite) => {
  const host = s.url ? domainOf(s.url) : null;
  return `${s.name}${s.account ? ` · ${s.account}` : ""}${host ? ` · ${host}` : ""} (${s.id.replace("properties/", "")})`;
};

/**
 * Every property of one kind, the ones that fit this website first. Nothing is hidden: a property named
 * differently, or for another domain, is still under "All other properties" for the owner to pick.
 */
export function propertyOptions(kind: "gsc" | "ga" | "gbp", domain: string | null, sites: GoogleSite[]): PropertyGroups {
  const d = domain ? domainOf(domain) : null;
  const matches: PropertyOption[] = [], others: PropertyOption[] = [];
  for (const s of sites.filter((x) => x.kind === kind)) {
    if (kind === "gsc") {
      const own = domainOf(s.id);
      const exact = !!d && own === d;
      // A Domain property of a parent domain covers this subdomain: sc-domain:alisamadii.com covers agency.alisamadii.com.
      const covers = !!d && !exact && isWholeDomainProperty(s.id) && !!own && d.endsWith(`.${own}`);
      const label = covers ? `${s.id.slice(10)} (whole domain, includes ${d})` : propertyLabel(s.id);
      (exact || covers ? matches : others).push({ id: s.id, label, exact });
    } else if (kind === "gbp") {
      // A Business Profile matches by the website it links to. The owner still confirms it.
      const exact = !!d && !!s.url && domainOf(s.url) === d;
      (exact ? matches : others).push({ id: s.id, label: s.detail ? `${s.name} · ${s.detail}` : s.name, exact });
    } else {
      const exact = !!d && !!s.url && domainOf(s.url) === d;
      (exact ? matches : others).push({ id: s.id, label: gaLabel(s), exact });
    }
  }
  const byLabel = (a: PropertyOption, b: PropertyOption) => a.label.localeCompare(b.label);
  return { matches: matches.sort((a, b) => Number(b.exact) - Number(a.exact) || byLabel(a, b)), others: others.sort(byLabel) };
}

/** Picks a property only when exactly one fits this website exactly. Otherwise the owner chooses. */
export function defaultChoice(g: PropertyGroups): string {
  const exact = g.matches.filter((o) => o.exact);
  return exact.length === 1 ? exact[0].id : "";
}

/**
 * Repos for a website, likely ones first. Matches the repo's own name (never the org's, which every repo shares)
 * against the domain's main word: "bunnysdonutshop" in bunnysdonutshop.com, "alisamadii" in agency.alisamadii.com.
 */
export function rankRepos(repos: { fullName: string; homepage: string | null }[], website: string) {
  const d = domainOf(website) ?? "";
  const labels = d.split(".");
  const main = (labels.length >= 2 ? labels[labels.length - 2] : labels[0] ?? "").replace(/[^a-z0-9]/g, "");
  const words = [main, ...labels.slice(0, -2)].filter((w) => w.length >= 4);
  const score = (r: { fullName: string; homepage: string | null }) => {
    const name = r.fullName.split("/")[1]?.toLowerCase().replace(/[^a-z0-9]/g, "") ?? "";
    if (r.homepage && domainOf(r.homepage) === d) return 3;
    if (main.length >= 4 && name.includes(main)) return 2;
    // Words of the repo name found in the domain: "bunny" and "donuts" in bunnysdonutshop.com.
    const parts = (r.fullName.split("/")[1] ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !/^[0-9a-f]{6,}$/.test(w));
    if (parts.filter((w) => main.includes(w)).length >= 2 || (parts.length === 1 && main.includes(parts[0]))) return 2;
    return words.some((w) => w !== main && name.includes(w.replace(/[^a-z0-9]/g, ""))) ? 1 : 0;
  };
  return repos.map((r) => ({ fullName: r.fullName, match: score(r) >= 2, s: score(r) }))
    .sort((a, b) => b.s - a.s || a.fullName.localeCompare(b.fullName))
    .map(({ fullName, match }) => ({ fullName, match }));
}
