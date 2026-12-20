import { EmptyState, Pill, Summary } from "@/components/ui";
import { getSettings, latestCheck, pagesFor, type ClientWithStatus } from "@/lib/data";
import { pageChecks } from "@/lib/pages";
import { PagesList, type PageView } from "./pages-list";

/** Website > Pages (design spec 7e): every page in the sitemap, and how it looks on Google and when shared. */
export async function Pages({ c }: { c: ClientWithStatus }) {
  const [rows, check, s] = await Promise.all([pagesFor(c.id), latestCheck(c.id), getSettings()]);
  const base = c.homeUrl ?? c.website;
  const host = new URL(base).host.replace(/^www\./, "");
  if (!rows.length) {
    return (
      <>
        <Summary icon="pages" who="Fixer" what="Every page and its tags">Every page in the sitemap, and how it looks on Google and when shared.</Summary>
        <EmptyState icon="pages" title="No pages read yet">Fixer reads every page in the sitemap at 6:00 AM. They show here after the next morning check.</EmptyState>
      </>
    );
  }
  const pages: PageView[] = rows.map((p) => {
    const url = new URL(p.path, base).href;
    const r = pageChecks({ path: p.path, url, title: p.title, description: p.description, robots: p.robots, canonical: p.canonical,
      ogImage: p.ogWidth && p.ogHeight ? { width: p.ogWidth, height: p.ogHeight } : null });
    return { path: p.path, title: p.title, description: p.description, inSitemap: p.inSitemap, image: p.ogImage?.startsWith("https://") ? p.ogImage : null, ...r };
  });
  const listed = pages.filter((p) => p.inSitemap);
  const missing = pages.filter((p) => !p.inSitemap).map((p) => p.path);
  const n = { good: listed.filter((p) => p.state === "good").length, work: listed.filter((p) => p.state === "work").length, hidden: listed.filter((p) => p.state === "hidden").length };
  const read = rows[0]!.checkedAt;
  const when = `${read.toLocaleDateString("en-US", { timeZone: s.timeZone, month: "short", day: "numeric" })} at ${read.toLocaleTimeString("en-US", { timeZone: s.timeZone, hour: "numeric", minute: "2-digit" })}`;
  return (
    <>
      <Summary icon="pages" who="Fixer" what="Every page and its tags">Every page in the sitemap, and how it looks on Google and when shared.</Summary>
      <section className="card flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5">
        <div className="min-w-0 flex-[1_1_240px]">
          <div className="text-[13.5px] font-semibold">{listed.length === 1 ? "1 page" : `${listed.length} pages`} in the sitemap</div>
          <div className="truncate text-xs text-text-muted">{check?.sitemapOk === false ? "No sitemap found" : `${host}/sitemap.xml`} · read {when}</div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Pill tone="good">{n.good} good</Pill>
          {n.work > 0 && <Pill tone="warn">{n.work} need work</Pill>}
          {n.hidden > 0 && <Pill tone="bad">{n.hidden} hidden from Google</Pill>}
        </div>
      </section>
      {missing.length > 0 && (
        <p className="rounded-card px-4 py-3 text-[13px] text-text-soft [overflow-wrap:anywhere]" style={{ background: "color-mix(in srgb, var(--warn) 10%, transparent)" }}>
          <span className="text-warn">!</span> {missing.length === 1 ? "1 page is" : `${missing.length} pages are`} on the site but missing from the sitemap: {missing.join(", ")}
        </p>
      )}
      <PagesList clientId={c.id} host={host} pages={pages} />
    </>
  );
}
