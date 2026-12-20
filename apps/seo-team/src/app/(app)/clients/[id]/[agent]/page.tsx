import { notFound, redirect } from "next/navigation";
import { Row, Suggestions } from "@/components/page/Main";
import { Card, Summary, table } from "@/components/ui";
import { OLD_SLUG } from "@/lib/tabs";
import { MetricPanel, type Tile } from "@/components/page/MetricPanel";
import { changesFor, sitemapState, gaFor, getClients, gscFor, suggestionRows, teamNotice, topRows, type ClientWithStatus } from "@/lib/data";
import { ChangesCard, chartMarkers } from "./changes-card";
import { shortDay } from "@/lib/dates";
import { appearanceName, countryName, deviceName } from "@/lib/names";
import type { RangeId } from "@/lib/periods";
import { propertyMismatch } from "@/lib/sites";
import { clicksTile, ctrTile, leadsTile, positionTile, seenTile, visitorsTile } from "@/lib/tiles";
import { changeSentence, num, parseRange, RANGE_WORDS, seenSentence, visitorsSentence } from "@/lib/words";
import { Atlas } from "./atlas";
import { ConnectMissing } from "./connect";
import { Fixer } from "./fixer";
import { AiAnswers } from "./ai";
import { Backlinks } from "./backlinks";
import { Pages } from "./pages";
import { Penny } from "./penny";
import { ScoutReports, type Report } from "./scout-reports";
import { WrongAddress } from "./wrong-address";
import { SitemapButton, type SitemapView } from "./sitemap-button";

const PAGES = { overview: "Overview", searches: "Searches", visitors: "Visitors", google: "Google rankings", ai: "AI answers", backlinks: "Backlinks", pages: "Pages", problems: "Problems", writing: "Writing" } as const;
type PageId = keyof typeof PAGES;

export async function generateMetadata({ params }: { params: Promise<{ agent: string }> }) {
  const { agent } = await params;
  return { title: `${PAGES[agent as PageId] ?? "Client"} · SEO Team` };
}

export default async function TabPage({ params, searchParams }: { params: Promise<{ id: string; agent: string }>; searchParams: Promise<{ range?: string; q?: string }> }) {
  const [{ id, agent }, sp] = await Promise.all([params, searchParams]);
  // Old one-page-per-agent addresses ("/sunny", "/scout") open the matching tab.
  if (agent in OLD_SLUG) redirect(`/clients/${id}/${OLD_SLUG[agent]}${sp.range ? `?range=${sp.range}` : ""}`);
  if (!(agent in PAGES)) notFound();
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const range = parseRange(sp.range);
  if (agent === "overview") return <Overview c={c} range={range} />;
  if (agent === "searches") return <Searches c={c} range={range} />;
  if (agent === "visitors") return <Visitors c={c} range={range} />;
  if (agent === "google") return <Atlas c={c} pick={sp.q} />;
  if (agent === "pages") return <Pages c={c} />;
  if (agent === "ai") return <AiAnswers c={c} />;
  if (agent === "backlinks") return <Backlinks c={c} />;
  if (agent === "writing") return <Penny c={c} />;
  return <Fixer c={c} />;
}

const position = (p: number) => {
  const r = Math.round(p);
  return { text: String(r), className: r > 20 ? "text-bad" : r > 10 ? "text-warn" : "" };
};

async function Overview({ c, range }: { c: ClientWithStatus; range: RangeId }) {
  const g = gscFor(c, range);
  const a = await gaFor(c, range);
  const tiles: Tile[] = [...(g ? [clicksTile(g)] : []), ...(a ? [visitorsTile(a), leadsTile(a)] : [])];
  const moved = propertyMismatch(c.gscProperty, c.homeUrl);
  const lead = moved ? `Google clicks look like they fell, but Search Console is still watching the old address. The site moved to ${moved}.` : g ? changeSentence("Google clicks", g.now.clicks, g.before?.clicks ?? null, range)
    : a ? visitorsSentence(a.now.visitors, a.before?.visitors ?? null, a.sources[0]?.source ?? null, range)
    : "No numbers from Google yet. They arrive with the next morning check.";
  const [searches, rows, notice, changes] = await Promise.all([g ? topRows(c.id, range, "query", 4) : [], suggestionRows({ clientId: c.id }), teamNotice([c.id]), changesFor(c.id)]);
  const lastDay = g?.lastDay ?? a?.lastDay ?? null;
  const visitors = a ? new Map(a.days.map((d) => [d.day, d.visitors])) : null;
  return (
    <>
      <Summary icon="sunny" who="Sunny" what="Overview">{lead}</Summary>
      <WrongAddress c={c} />
      {tiles.length > 0 && <MetricPanel tiles={tiles} labels={g?.labels ?? a!.points.labels} changes={lastDay ? chartMarkers(changes, range, lastDay) : []} />}
      <ChangesCard c={c} changes={changes} range={range} lastDay={lastDay} visitors={visitors} />
      <Row>
        <Suggestions rows={rows} notice={notice} />
        {g && (
          <Card title="Top searches" note="Positions 1 to 10 are page one" className="flex-[2_1_min(340px,100%)]">
            {searches.length === 0 ? <p className="px-4 py-4 text-[13px] text-text-muted">No searches with clicks {RANGE_WORDS[range].replace("last", "in the last")}.</p> : (
              <table className={table.wrap}>
                <thead>
                  <tr className={table.headRow}>
                    <th scope="col" className="w-[58%] text-left">Search</th>
                    <th scope="col" className="w-[20%] text-right">Clicks</th>
                    <th scope="col" className="w-[22%] text-right">Position</th>
                  </tr>
                </thead>
                <tbody>
                  {searches.map((r) => {
                    const p = position(r.position);
                    return (
                      <tr key={r.key} className={table.row}>
                        <th scope="row" className="text-left font-normal [overflow-wrap:anywhere]">{r.key}</th>
                        <td className="text-right tabular-nums">{num(r.clicks)}</td>
                        <td className="text-right tabular-nums"><span className={p.className}>{p.text}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>
        )}
      </Row>
    </>
  );
}

async function Searches({ c, range }: { c: ClientWithStatus; range: RangeId }) {
  if (!c.gscProperty) return <Missing c={c} agent="scout" what="Search Console" />;
  const g = gscFor(c, range);
  if (!g) return <Waiting c={c} agent="scout" />;
  const kinds = [["query", "Queries", "Search", (k: string) => k], ["page", "Pages", "Page", pagePath], ["country", "Countries", "Country", countryName], ["device", "Devices", "Device", deviceName], ["appearance", "Search appearance", "Appearance", appearanceName]] as const;
  const reports: Report[] = await Promise.all(kinds.map(async ([kind, label, head, name]) => ({
    label, head,
    rows: (await topRows(c.id, range, kind)).map((r) => ({ name: name(r.key), clicks: r.clicks, seen: r.impressions, position: r.position })),
  })));
  const days = c.days.filter((d) => d.day >= g.periods.now.start && d.day <= g.periods.now.end).reverse();
  reports.push({ label: "Days", head: "Day", rows: days.map((d) => ({ name: shortDay(d.day), clicks: d.clicks, seen: d.impressions, position: d.position })) });
  const [rows, changes, sm] = await Promise.all([suggestionRows({ clientId: c.id, foundBy: "scout" }), changesFor(c.id), sitemapState(c.id)]);
  return (
    <>
      <Summary icon="scout" who="Scout" what="Google searches" aside={<SitemapButton clientId={c.id} view={sitemapView(sm)} />}>
        {seenSentence(c.name, g.now.impressions, g.before?.impressions ?? null, range)}
      </Summary>
      <WrongAddress c={c} />
      <MetricPanel tiles={[clicksTile(g, "Clicks"), seenTile(g), ctrTile(g), positionTile(g)]} labels={g.labels} changes={chartMarkers(changes, range, g.lastDay)} />
      <ScoutReports reports={reports} />
      <Suggestions rows={rows} />
    </>
  );
}

async function Visitors({ c, range }: { c: ClientWithStatus; range: RangeId }) {
  if (!c.gaProperty) return <Missing c={c} agent="pulse" what="Analytics" />;
  const a = await gaFor(c, range);
  if (!a) return <Waiting c={c} agent="pulse" />;
  const top = a.sources[0]?.visitors ?? 0;
  const [rows, changes] = await Promise.all([suggestionRows({ clientId: c.id, foundBy: "pulse" }), changesFor(c.id)]);
  return (
    <>
      <Summary icon="pulse" who="Pulse" what="Website visitors">{visitorsSentence(a.now.visitors, a.before?.visitors ?? null, a.sources[0]?.source ?? null, range)}</Summary>
      <MetricPanel tiles={[visitorsTile(a), leadsTile(a)]} labels={a.points.labels} changes={chartMarkers(changes, range, a.lastDay)} />
      <Card title="Where visitors came from" note={RANGE_WORDS[range].replace(/^./, (x) => x.toUpperCase())}>
        <div className="px-4 py-2">
          {a.sources.length === 0 ? <p className="py-2 text-[13px] text-text-muted">No visits {RANGE_WORDS[range].replace("last", "in the last")}.</p> : a.sources.map((s) => (
            <div key={s.source} className="py-2 text-[13px]">
              <div className="flex justify-between gap-4"><span>{s.source}</span><span className="font-medium tabular-nums">{num(s.visitors)}</span></div>
              <div aria-hidden className="mt-1.5 h-1.5 rounded-full bg-accent" style={{ width: `${top ? Math.max(1, (s.visitors / top) * 100) : 0}%` }} />
            </div>
          ))}
        </div>
      </Card>
      <Suggestions rows={rows} />
    </>
  );
}

function Waiting({ c, agent }: { c: ClientWithStatus; agent: "scout" | "pulse" }) {
  const latest = c.collects[0];
  return (
    <>
      <Summary icon={agent} who={agent === "scout" ? "Scout" : "Pulse"} what={agent === "scout" ? "Google searches" : "Website visitors"}>
        {latest?.ok === false ? "The last check could not read Google. The team tries again tomorrow morning." : "No numbers from Google yet. They arrive with the next morning check."}
      </Summary>
      <WrongAddress c={c} />
    </>
  );
}

function Missing({ c, agent, what }: { c: ClientWithStatus; agent: "scout" | "pulse"; what: "Search Console" | "Analytics" }) {
  return (
    <>
      <Summary icon={agent} who={agent === "scout" ? "Scout" : "Pulse"} what={agent === "scout" ? "Google searches" : "Website visitors"}>
        {what === "Search Console" ? `${c.name} has no Search Console, so Scout has no search numbers.` : `${c.name} has no Analytics, so Pulse has no visitor numbers.`}
      </Summary>
      <ConnectMissing clientId={c.id} what={what} />
    </>
  );
}

/** "/brake-repair" from "https://example.com/brake-repair". The home page reads "/". */
function pagePath(url: string) {
  try { const u = new URL(url); return decodeURI(u.pathname + u.search); } catch { return url; }
}


/** "Google read it Dec 16 · 27 pages", or what went wrong, in plain words. */
function sitemapView(sm: Awaited<ReturnType<typeof sitemapState>>): SitemapView {
  const busy = sm.job?.status === "waiting" || sm.job?.status === "running";
  // A failed Resubmit is news for an hour; after that, show what Google says about the sitemap.
  if (sm.job?.status === "failed" && Date.now() - sm.job.createdAt.getTime() < 3_600_000) return { busy, line: `! ${sm.job.error ?? "Google did not take it"}`, tone: "amber" };
  const errors = sm.list.reduce((t, m) => t + m.errors, 0);
  const pages = sm.list.reduce((t, m) => t + (m.pages ?? 0), 0);
  const read = sm.list.map((m) => m.lastDownloaded).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  const sent = sm.job?.status === "done" && Date.now() - sm.job.createdAt.getTime() < 86_400_000;
  if (!sm.list.length) return { busy, line: sent ? "✓ Sent to Google" : "No sitemap in Search Console yet", tone: sent ? "green" : "muted" };
  if (errors) return { busy, line: `! Google found ${errors} ${errors === 1 ? "error" : "errors"} in the sitemap`, tone: "amber" };
  const when = read ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(read) : null;
  return { busy, line: `${sent ? "✓ Sent to Google. " : ""}${when ? `Google read it ${when}` : "Google has not read it yet"}${pages ? ` · ${pages} pages` : ""}`, tone: sent ? "green" : "muted" };
}
