import { Emoji } from "@/components/controls";
import { Hero, Main, SectionTitle, Suggestions } from "@/components/page/Main";
import { getSettings, latestCheck, suggestionRows, type ClientWithStatus } from "@/lib/data";
import { longToday } from "@/lib/dates";
import { fixerChecks, fixerSentence } from "@/lib/team";

export async function Fixer({ c }: { c: ClientWithStatus }) {
  const [check, rows, s] = await Promise.all([latestCheck(c.id), suggestionRows({ clientId: c.id, foundBy: "fixer" }), getSettings()]);
  const t = fixerChecks(check);
  const tiles = [["Hidden pages", t.hidden], ["Broken links", t.broken], ["Load time on a phone", t.speed], ["Sitemap", t.sitemap]] as const;
  return (
    <Main title={longToday(new Date(), s.timeZone)}>
      <Hero icon={<Emoji name="fixer" size={84} />} title="Fixer" lead={fixerSentence(check)} />
      <section aria-label="Website checks" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-4">
        {tiles.map(([label, v]) => (
          <div key={label} className="rounded-card bg-card px-5 py-[18px]">
            <div className="text-[0.9375rem] text-text-soft">{label}</div>
            <div className={`mt-1 text-[1.375rem] font-bold tracking-[-0.015em] ${v.className}`}>{v.value}</div>
          </div>
        ))}
      </section>
      {check && check.copies.map((c) => (
        <section key={c.url} className="rounded-card bg-card p-5">
          <p className="font-semibold text-amber">! An old copy of the site is still live</p>
          <p className="mt-1 break-words text-text-soft">
            {c.url} answers with its own pages, and Google can still list them. Google then sees two shops with the same pages and has to pick one, so the real site loses some of its place.
          </p>
          <p className="mt-2 text-text-muted">
            Hide it from Google where it is built (in Wix: Settings, SEO, turn off &ldquo;Let search engines index your site&rdquo;), or point each of its pages to the real site with a canonical tag. Orders and checkout keep working.
          </p>
        </section>
      ))}
      {check && check.hiddenPages.length + check.brokenLinks.length > 0 && (
        <section className="rounded-card bg-card px-5 py-1">
          {check.hiddenPages.map((h) => (
            <p key={h.url} className="border-line py-3.5 [overflow-wrap:anywhere] [&+&]:border-t">
              <span className="text-red">✕ Hidden from Google:</span> {h.url} <span className="text-text-muted">({h.reason})</span>
            </p>
          ))}
          {check.brokenLinks.map((b) => (
            <p key={b.from + b.to} className="border-line py-3.5 [overflow-wrap:anywhere] [&+&]:border-t">
              <span className="text-red">✕ Broken link ({b.status}):</span> {b.to} <span className="text-text-muted">on {b.from}</span>
            </p>
          ))}
        </section>
      )}
      {check && check.pageIssues.length > 0 && (
        <section>
          <SectionTitle small>Titles and headings</SectionTitle>
          <div className="rounded-card bg-card px-5 py-1">
            {check.pageIssues.map((p, i) => (
              <p key={p.url + p.issue + i} className="border-line py-3.5 [overflow-wrap:anywhere] [&+&]:border-t">
                <span className="text-amber">! {p.issue}:</span> <span className="text-text-soft">{p.url.replace(/^https?:\/\/[^/]+/, "") || "/"}</span>
              </p>
            ))}
          </div>
        </section>
      )}
      {check && (
        <p className="-mt-3 mx-1 text-sm text-text-muted">
          Checked {check.pagesChecked ?? 0} pages from the sitemap and Search Console: status, noindex, links, titles, descriptions, headings and canonicals.
          {check.pageIssues.length === 0 && " ✓ Every title, description and heading is in order."} Phone speed is not checked yet.
        </p>
      )}
      <div className="flex flex-wrap items-start gap-x-6 gap-y-7"><Suggestions rows={rows} /></div>
    </Main>
  );
}
