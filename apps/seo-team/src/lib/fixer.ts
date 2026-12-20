/** Fixer's rules: plain checks on a page as Google would see it. Each one has a test. */

/** An attribute's value, with either kind of quote, so "Bunny's" survives inside double quotes. */
export function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
}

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
    const href = attr(tag, "href");
    if (href) try { return new URL(href, base).href; } catch { return null; }
  }
  return null;
}

/** The robots meta tags (robots and googlebot) joined with the X-Robots-Tag header, as one plain line. */
export function robotsText(html: string, header: string): string {
  const out: string[] = [];
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? [])
    if (/name\s*=\s*["']?(robots|googlebot)["']?/i.test(tag)) { const c = attr(tag, "content"); if (c) out.push(c.trim()); }
  if (header.trim()) out.push(header.trim());
  return out.join(", ");
}

/** The og:image address, made absolute. */
export function ogImageOf(html: string, base: URL): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if ((attr(tag, "property") ?? attr(tag, "name") ?? "").toLowerCase() !== "og:image") continue;
    const c = attr(tag, "content");
    if (c) try { return new URL(c.trim(), base).href; } catch { return null; }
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

const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

/** Title, description, heading and canonical of one page. */
export function pageParts(html: string, url: URL) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  let description: string | null = null;
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? [])
    if (/name\s*=\s*["']description["']/i.test(tag)) description = attr(tag, "content") ?? "";
  return {
    title: title === undefined ? null : text(title),
    description: description === null ? null : text(description),
    h1: (html.match(/<h1[\s>]/gi) ?? []).length,
    canonical: canonicalOf(html, url),
  };
}

/** What Google reads first on a page, checked the way an SEO would. Plain words for the owner. */
export function pageIssues(p: ReturnType<typeof pageParts>, url: string): string[] {
  const out: string[] = [];
  if (!p.title) out.push("No page title");
  else if (p.title.length > 65) out.push(`Title is ${p.title.length} characters, Google shows about 60`);
  if (p.description === null || p.description === "") out.push("No description");
  else if (p.description.length > 170) out.push(`Description is ${p.description.length} characters, Google shows about 155`);
  if (p.h1 === 0) out.push("No main heading (h1)");
  if (p.h1 > 1) out.push(`${p.h1} main headings (h1), there should be one`);
  if (!p.canonical) out.push("No canonical tag");
  else if (p.canonical.replace(/\/$/, "") !== url.replace(/\/$/, "")) out.push(`Canonical points to another page: ${p.canonical}`);
  return out;
}

/** The same title or description on several pages makes Google guess which one to show. */
export function duplicates(pages: { url: string; title: string | null; description: string | null }[]) {
  const out: { url: string; issue: string }[] = [];
  for (const key of ["title", "description"] as const) {
    const by = new Map<string, string[]>();
    for (const p of pages) if (p[key]) by.set(p[key]!, [...(by.get(p[key]!) ?? []), p.url]);
    for (const [, urls] of by) if (urls.length > 1) for (const url of urls) out.push({ url, issue: `Same ${key} as ${urls.length - 1} other ${urls.length === 2 ? "page" : "pages"}` });
  }
  return out;
}

/** Types that carry a business's own details. Any JSON-LD node with an address and a phone counts too. */
const BUSINESS_TYPE = /(LocalBusiness|Store|Restaurant|Bakery|CafeOrCoffeeShop|FoodEstablishment|AutoRepair|AutomotiveBusiness|HomeAndConstructionBusiness|Contractor|Plumber|Electrician|RoofingContractor|HVACBusiness|LegalService|MedicalBusiness|Dentist|HealthAndBeautyBusiness|ProfessionalService|LodgingBusiness|SportsActivityLocation|EntertainmentBusiness|FinancialService|RealEstateAgent|ChildCare|DryCleaningOrLaundry|EmergencyService|GovernmentOffice|Library|RecyclingCenter|SelfStorage|TouristInformationCenter|AnimalShelter|ArchiveOrganization|EmploymentAgency|InternetCafe|RadioStation|ShoppingCenter|TelevisionStation|TravelAgency)$/;

/** Business details in the code: a LocalBusiness (or one of its kinds) in the page's JSON-LD. */
export function hasLocalBusiness(html: string): boolean {
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(m[1]!.trim()); } catch { continue; }
    const stack: unknown[] = [data];
    while (stack.length) {
      const node = stack.pop();
      if (Array.isArray(node)) { stack.push(...node); continue; }
      if (!node || typeof node !== "object") continue;
      const o = node as Record<string, unknown>;
      const types = ([] as unknown[]).concat(o["@type"] ?? []).map(String);
      if (types.some((t) => BUSINESS_TYPE.test(t))) return true;
      if (o.address && o.telephone) return true;
      stack.push(...Object.values(o).filter((v) => v && typeof v === "object"));
    }
  }
  return false;
}

/** The text of the page's footer, or null when it has none. Scripts and styles are left out. */
export function footerText(html: string): string | null {
  const parts = [...html.matchAll(/<footer\b[^>]*>([\s\S]*?)<\/footer>/gi)];
  if (!parts.length) return null;
  const body = parts.at(-1)![1]!.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ");
  return text(body.replace(/<a\b[^>]*href\s*=\s*["']tel:([^"']+)["'][^>]*>/gi, " $1 ")).slice(0, 2000);
}
