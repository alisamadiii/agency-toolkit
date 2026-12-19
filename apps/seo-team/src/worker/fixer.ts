import { and, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clients, gscRows, siteChecks } from "@/db/schema";
import { blockedBy, canonicalOf, COPY_SUBDOMAINS, duplicates, footerText, hasLocalBusiness, hasNoindex, internalLinks, isCopy, pageIssues, pageParts, robotsRules, sitemapLocs } from "@/lib/fixer";
import { domainOf } from "@/lib/sites";
import { eachLimited } from "./morning";
import type { LocalFound } from "@/lib/local-seo";
import { log } from "./log";
import { writeLog } from "./log-entry";
import { describeSiteCheck } from "@/lib/log-rows";
import { phoneSeconds } from "./pagespeed";
import { fetchOnDomain } from "./safe-fetch";

type Client = typeof clients.$inferSelect;
export const MAX_PAGES = 200;
export const MAX_LINKS = 150;

const clean = (u: string) => { try { const x = new URL(u); x.hash = ""; return x.href; } catch { return null; } };
const isHtml = (type: string) => type.includes("html");

/**
 * Fixer's morning check, as Google would see the site:
 * - hidden pages: in the sitemap or with clicks in the last 3 months, but now broken, noindex or blocked;
 * - broken links: internal links on those pages that answer 4xx or 5xx;
 * - copies: an old or shop copy of the site, on another address of the same domain, that Google can still index.
 * Polite: 2 requests at a time, 10 seconds each, our own user agent, the client's own domain only.
 */
export async function checkSite(db: Db, client: Client) {
  const domain = domainOf(client.website);
  if (!domain) return null;
  const home = await fetchOnDomain(`https://${domain}/`, domain);
  const main = home.url;
  const origin = `${main.protocol}//${main.host}`;

  let rules: string[] = [];
  try { const r = await fetchOnDomain(`${origin}/robots.txt`, domain); if (r.status === 200) rules = robotsRules(r.body.toString("utf8")); } catch {}

  // The sitemap, following an index, up to 200 pages.
  const inSitemap: string[] = [];
  let sitemapOk = false;
  try {
    const queue = [`${origin}/sitemap.xml`];
    for (let i = 0; i < queue.length && i < 11 && inSitemap.length < MAX_PAGES; i++) {
      const s = await fetchOnDomain(queue[i], domain);
      if (s.status !== 200) continue;
      const { locs, index } = sitemapLocs(s.body.toString("utf8"));
      if (index) queue.push(...locs); else { inSitemap.push(...locs); sitemapOk ||= locs.length > 0; }
    }
  } catch {}

  // Pages that brought clicks in the last 3 months, from Search Console.
  const withClicks = (await db.select({ key: gscRows.key }).from(gscRows)
    .where(and(eq(gscRows.clientId, client.id), eq(gscRows.kind, "page"), eq(gscRows.range, "3m"), gt(gscRows.clicks, 0)))).map((r) => r.key);

  // The website steps of Local SEO: business details in the code of each page, and the footer of the home page.
  const local: LocalFound = { pages: 0, schemaPages: 0, footer: isHtml(home.type) ? footerText(home.body.toString("utf8")) : null, phoneSeconds: null };
  const pages = [...new Set([...inSitemap, ...withClicks].map(clean).filter((u): u is string => !!u))].slice(0, MAX_PAGES);
  const hidden: { url: string; reason: string }[] = [];
  const links = new Map<string, string>(); // link -> first page it was found on
  const parts = new Map<string, ReturnType<typeof pageParts>>(); // final address -> what Google reads first
  await eachLimited(pages, 2, async (url) => {
    const path = new URL(url).pathname + new URL(url).search;
    const blocked = blockedBy(path, rules);
    if (blocked) { hidden.push({ url, reason: `blocked by robots.txt (${blocked})` }); return; }
    let r;
    try { r = await fetchOnDomain(url, domain); } catch (e) { hidden.push({ url, reason: (e as Error).message.slice(0, 80) }); return; }
    if (r.status >= 400) { hidden.push({ url, reason: `broken (${r.status})` }); return; }
    const html = isHtml(r.type) ? r.body.toString("utf8") : "";
    if (hasNoindex(html, r.robots)) { hidden.push({ url, reason: "noindex" }); return; }
    // An old address that redirects is checked once, at the page it lands on.
    if (html) {
      const part = pageParts(html, r.url);
      // "/menu?menu=x" that names "/menu" as its canonical is the same page, so it is checked as "/menu".
      const noQuery = r.url.origin + r.url.pathname;
      const key = r.url.search && part.canonical === noQuery ? noQuery : r.url.href;
      if (!parts.has(key)) {
        parts.set(key, part);
        local.pages++;
        if (hasLocalBusiness(html)) local.schemaPages++;
      }
    }
    for (const l of internalLinks(html, r.url)) if (!links.has(l)) links.set(l, url);
  });

  const checked = new Set(pages);
  const toCheck = [...links].filter(([l]) => !checked.has(l)).slice(0, MAX_LINKS);
  const broken: { from: string; to: string; status: number }[] = [];
  await eachLimited(toCheck, 2, async ([to, from]) => {
    try { const r = await fetchOnDomain(to, domain); if (r.status >= 400) broken.push({ from, to, status: r.status }); } catch {}
  });

  // Other copies of the site: old-site subdomains, the www or plain twin, and any host Search Console reports.
  const hosts = new Set<string>([...COPY_SUBDOMAINS.map((s) => `${s}.${domain}`), main.host === domain ? `www.${domain}` : domain]);
  for (const k of withClicks) { try { hosts.add(new URL(k).host); } catch {} }
  hosts.delete(main.host);
  const copies: { url: string; reason: string }[] = [];
  for (const host of hosts) {
    try {
      const r = await fetchOnDomain(`https://${host}/`, domain, 8_000);
      const html = isHtml(r.type) ? r.body.toString("utf8") : "";
      let robotsAll = false;
      try { const rt = await fetchOnDomain(`https://${r.url.host}/robots.txt`, domain, 8_000); robotsAll = rt.status === 200 && !!blockedBy("/", robotsRules(rt.body.toString("utf8"))); } catch {}
      const reason = robotsAll ? null : isCopy({ status: r.status, finalHost: r.url.host, noindex: hasNoindex(html, r.robots), canonical: canonicalOf(html, r.url) }, main.host);
      if (reason) copies.push({ url: `https://${r.url.host}/`, reason });
    } catch { /* no such address: nothing to do */ }
  }

  const pageIssueList = [
    ...[...parts].flatMap(([url, p]) => pageIssues(p, url).map((issue) => ({ url, issue }))),
    ...duplicates([...parts].map(([url, p]) => ({ url, title: p.title, description: p.description }))),
  ];
  local.phoneSeconds = await phoneSeconds(main.href).catch((e) => { log("warn", `${client.name}: no phone speed: ${(e as Error).message}`); return null; });
  const row = { clientId: client.id, hiddenPages: hidden, brokenLinks: broken, phoneLoadSeconds: local.phoneSeconds, local, sitemapOk, copies, pageIssues: pageIssueList, pagesChecked: pages.length };
  await db.insert(siteChecks).values(row);
  await writeLog(db, client.id, describeSiteCheck(row));
  return row;
}

/** Every client, 3 at a time. One site that is down never stops the others. */
export async function checkAllSites(db: Db) {
  const list = await db.select().from(clients).where(sql`${clients.archivedAt} is null`);
  await eachLimited(list, 3, async (c) => {
    try {
      const r = await checkSite(db, c);
      if (r) log("info", `${c.name}: Fixer checked ${r.pagesChecked} pages: ${r.hiddenPages.length} hidden, ${r.brokenLinks.length} broken links, ${r.copies.length} copies, ${r.pageIssues.length} title or heading issues`);
    } catch (e) {
      log("error", `${c.name}: Fixer could not check the site: ${(e as Error).message}`);
    }
  });
}
