import { Note, Suggestions } from "@/components/page/Main";
import { Card, Summary } from "@/components/ui";
import { latestCheck, suggestionRows, type ClientWithStatus } from "@/lib/data";
import { fixerChecks, fixerSentence } from "@/lib/team";

export async function Fixer({ c }: { c: ClientWithStatus }) {
  const [check, rows] = await Promise.all([latestCheck(c.id), suggestionRows({ clientId: c.id, foundBy: "fixer" })]);
  const t = fixerChecks(check);
  const tiles = [["Hidden pages", t.hidden], ["Broken links", t.broken], ["Load time on a phone", t.speed], ["Sitemap", t.sitemap]] as const;
  return (
    <>
      <Summary icon="fixer" who="Fixer" what="Website">{fixerSentence(check)}</Summary>
      <section aria-label="Website checks" className="card grid grid-cols-4 overflow-hidden max-[760px]:grid-cols-2">
        {tiles.map(([label, v], i) => (
          <div key={label} className={`min-w-0 px-4 py-3.5 ${i ? "border-l border-line" : ""} max-[760px]:[&:nth-child(odd)]:border-l-0 max-[760px]:[&:nth-child(n+3)]:border-t`}>
            <div className="text-[12.5px] text-text-muted">{label}</div>
            <div className={`mt-1 text-lg leading-8 font-semibold ${v.className}`}>{v.value}</div>
          </div>
        ))}
      </section>
      {check && check.copies.map((c) => (
        <section key={c.url} className="card p-4 text-[13px]">
          <p className="text-sm font-semibold text-warn">! An old copy of the site is still live</p>
          <p className="mt-1 break-words text-text-soft">
            {c.url} answers with its own pages, and Google can still list them. Google then sees two shops with the same pages and has to pick one, so the real site loses some of its place.
          </p>
          <p className="mt-2 text-text-muted">
            Hide it from Google where it is built (in Wix: Settings, SEO, turn off &ldquo;Let search engines index your site&rdquo;), or point each of its pages to the real site with a canonical tag. Orders and checkout keep working.
          </p>
        </section>
      ))}
      {check && check.hiddenPages.length + check.brokenLinks.length > 0 && (
        <Card title="Problems found">
          {check.hiddenPages.map((h) => (
            <p key={h.url} className="border-line px-4 py-2.5 text-[13px] [overflow-wrap:anywhere] [&+&]:border-t">
              <span className="text-bad">✕ Hidden from Google:</span> {h.url} <span className="text-text-muted">({h.reason})</span>
            </p>
          ))}
          {check.brokenLinks.map((b) => (
            <p key={b.from + b.to} className="border-line px-4 py-2.5 text-[13px] [overflow-wrap:anywhere] [&+&]:border-t">
              <span className="text-bad">✕ Broken link ({b.status}):</span> {b.to} <span className="text-text-muted">on {b.from}</span>
            </p>
          ))}
        </Card>
      )}
      {check && check.pageIssues.length > 0 && (
        <Card title="Titles and headings">
          <div>
            {check.pageIssues.map((p, i) => (
              <p key={p.url + p.issue + i} className="border-line px-4 py-2.5 text-[13px] [overflow-wrap:anywhere] [&+&]:border-t">
                <span className="text-warn">! {p.issue}:</span> <span className="text-text-soft">{p.url.replace(/^https?:\/\/[^/]+/, "") || "/"}</span>
              </p>
            ))}
          </div>
        </Card>
      )}
      {check && (
        <Note>
          Checked {check.pagesChecked ?? 0} pages from the sitemap and Search Console: status, noindex, links, titles, descriptions, headings and canonicals.
          {check.pageIssues.length === 0 && " ✓ Every title, description and heading is in order."} Phone speed is not checked yet.
        </Note>
      )}
      <Suggestions rows={rows} />
    </>
  );
}
