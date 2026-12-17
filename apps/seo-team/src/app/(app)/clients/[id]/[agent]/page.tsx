import Link from "next/link";
import { notFound } from "next/navigation";
import { Emoji } from "@/components/controls";
import { Hero, Main, Note, SectionTitle, Suggestions } from "@/components/page/Main";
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
import { Penny } from "./penny";
import { ScoutReports, type Report } from "./scout-reports";
import { WrongAddress } from "./wrong-address";
import { SitemapButton, type SitemapView } from "./sitemap-button";

const AGENTS = { sunny: "Sunny", scout: "Scout", pulse: "Pulse", atlas: "Atlas", penny: "Penny", fixer: "Fixer" } as const;
type Agent = keyof typeof AGENTS;

export async function generateMetadata({ params }: { params: Promise<{ agent: string }> }) {
  const { agent } = await params;
  return { title: `${AGENTS[agent as Agent] ?? "Client"} · SEO Team` };
}

export default async function AgentPage({ params, searchParams }: { params: Promise<{ id: string; agent: string }>; searchParams: Promise<{ range?: string; q?: string }> }) {
  const [{ id, agent }, sp] = await Promise.all([params, searchParams]);
  if (!(agent in AGENTS)) notFound();
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const range = parseRange(sp.range);
  if (agent === "sunny") return <Sunny c={c} range={range} />;
  if (agent === "scout") return <Scout c={c} range={range} />;
  if (agent === "pulse") return <Pulse c={c} range={range} />;
  if (agent === "atlas") return <Atlas c={c} pick={sp.q} />;
  if (agent === "penny") return <Penny c={c} />;
  return <Fixer c={c} />;
}

const position = (p: number) => {
  const r = Math.round(p);
  return { text: String(r), className: r > 20 ? "text-red" : r > 10 ? "text-amber" : "" };
};

async function Sunny({ c, range }: { c: ClientWithStatus; range: RangeId }) {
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
    <Main title="Compared with the period before" range={range}>
      <Hero icon={<Emoji name="sunny" size={84} />} title={c.name} lead={lead}
        aside={<Link href={`/clients/${c.id}/atlas`} className="press flex min-h-11 items-center gap-2 rounded-[22px] bg-selected pr-5 pl-3 font-medium"><Emoji name="atlas" size={28} />See local rankings</Link>} />
      <WrongAddress c={c} />
      {tiles.length > 0 && <MetricPanel tiles={tiles} labels={g?.labels ?? a!.points.labels} cols={tiles.length === 3 ? 3 : 2} changes={lastDay ? chartMarkers(changes, range, lastDay) : []} />}
      <ChangesCard c={c} changes={changes} range={range} lastDay={lastDay} visitors={visitors} />
      <div className="flex flex-wrap items-start gap-x-6 gap-y-7">
        <Suggestions rows={rows} notice={notice} />
        {g && (
          <section className="min-w-0 flex-[2_1_min(340px,100%)]">
            <SectionTitle>Top searches</SectionTitle>
            <div className="rounded-card bg-card px-5 py-1.5">
              {searches.length === 0 ? <p className="py-[22px] text-text-muted">No searches with clicks {RANGE_WORDS[range].replace("last", "in the last")}.</p> : (
                <table className="w-full border-separate border-spacing-0 text-[0.9375rem] [&_tbody_tr:last-child>*]:border-b-0">
                  <thead>
                    <tr className="[&>th]:border-b [&>th]:border-line [&>th]:py-3 [&>th]:font-normal [&>th]:text-text-muted">
                      <th scope="col" className="w-[58%] text-left">{RANGE_WORDS[range].replace(/^./, (x) => x.toUpperCase())}</th>
                      <th scope="col" className="w-[20%] text-right">Clicks</th>
                      <th scope="col" className="w-[22%] text-right">Position</th>
                    </tr>
                  </thead>
                  <tbody>
                    {searches.map((r) => {
                      const p = position(r.position);
                      return (
                        <tr key={r.key} className="[&>*]:border-b [&>*]:border-line">
                          <th scope="row" className="py-3.5 pr-2 text-left font-medium [overflow-wrap:anywhere]">{r.key}</th>
                          <td className="py-3.5 text-right tabular-nums">{num(r.clicks)}</td>
                          <td className="py-3.5 text-right tabular-nums"><span className={p.className}>{p.text}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            <Note>Positions 1 to 10 are usually on page one.</Note>
          </section>
        )}
      </div>
    </Main>
  );
}

async function Scout({ c, range }: { c: ClientWithStatus; range: RangeId }) {
  if (!c.gscProperty) return <Missing c={c} agent="scout" what="Search Console" range={range} />;
  const g = gscFor(c, range);
  if (!g) return <Waiting c={c} agent="scout" range={range} />;
  const kinds = [["query", "Queries", "Search", (k: string) => k], ["page", "Pages", "Page", pagePath], ["country", "Countries", "Country", countryName], ["device", "Devices", "Device", deviceName], ["appearance", "Search appearance", "Appearance", appearanceName]] as const;
  const reports: Report[] = await Promise.all(kinds.map(async ([kind, label, head, name]) => ({
    label, head,
    rows: (await topRows(c.id, range, kind)).map((r) => ({ name: name(r.key), clicks: r.clicks, seen: r.impressions, position: r.position })),
  })));
  const days = c.days.filter((d) => d.day >= g.periods.now.start && d.day <= g.periods.now.end).reverse();
  reports.push({ label: "Days", head: "Day", rows: days.map((d) => ({ name: shortDay(d.day), clicks: d.clicks, seen: d.impressions, position: d.position })) });
  const [rows, changes, sm] = await Promise.all([suggestionRows({ clientId: c.id, foundBy: "scout" }), changesFor(c.id), sitemapState(c.id)]);
  return (
    <Main title="Compared with the period before" range={range}>
      <Hero icon={<Emoji name="scout" size={84} />} title="Scout" lead={seenSentence(c.name, g.now.impressions, g.before?.impressions ?? null, range)}
        aside={<SitemapButton clientId={c.id} view={sitemapView(sm)} />} />
      <WrongAddress c={c} />
      <MetricPanel tiles={[clicksTile(g, "Clicks"), seenTile(g), ctrTile(g), positionTile(g)]} labels={g.labels} cols={4} changes={chartMarkers(changes, range, g.lastDay)} />
      <ScoutReports reports={reports} />
      <div className="flex flex-wrap items-start gap-x-6 gap-y-7"><Suggestions rows={rows} /></div>
    </Main>
  );
}

async function Pulse({ c, range }: { c: ClientWithStatus; range: RangeId }) {
  if (!c.gaProperty) return <Missing c={c} agent="pulse" what="Analytics" range={range} />;
  const a = await gaFor(c, range);
  if (!a) return <Waiting c={c} agent="pulse" range={range} />;
  const top = a.sources[0]?.visitors ?? 0;
  const [rows, changes] = await Promise.all([suggestionRows({ clientId: c.id, foundBy: "pulse" }), changesFor(c.id)]);
  return (
    <Main title="Compared with the period before" range={range}>
      <Hero icon={<Emoji name="pulse" size={84} />} title="Pulse" lead={visitorsSentence(a.now.visitors, a.before?.visitors ?? null, a.sources[0]?.source ?? null, range)} />
      <MetricPanel tiles={[visitorsTile(a), leadsTile(a)]} labels={a.points.labels} cols={2} changes={chartMarkers(changes, range, a.lastDay)} />
      <section className="rounded-card bg-card p-5">
        <h2 className="mb-3.5 text-xl leading-tight font-bold tracking-[-0.015em]">Where visitors came from, {RANGE_WORDS[range]}</h2>
        {a.sources.length === 0 ? <p className="text-text-muted">No visits {RANGE_WORDS[range].replace("last", "in the last")}.</p> : a.sources.map((s) => (
          <div key={s.source} className="py-2">
            <div className="flex justify-between gap-4"><span>{s.source}</span><span className="font-semibold tabular-nums">{num(s.visitors)}</span></div>
            <div aria-hidden className="mt-1.5 h-2.5 rounded-[5px] bg-blue" style={{ width: `${top ? Math.max(1, (s.visitors / top) * 100) : 0}%` }} />
          </div>
        ))}
      </section>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-7"><Suggestions rows={rows} /></div>
    </Main>
  );
}

function Waiting({ c, agent, range }: { c: ClientWithStatus; agent: "scout" | "pulse"; range: RangeId }) {
  const latest = c.collects[0];
  return (
    <Main title="Compared with the period before" range={range}>
      <Hero icon={<Emoji name={agent} size={84} />} title={AGENTS[agent]}
        lead={latest?.ok === false ? "The last check could not read Google. The team tries again tomorrow morning." : "No numbers from Google yet. They arrive with the next morning check."} />
      <WrongAddress c={c} />
    </Main>
  );
}

function Missing({ c, agent, what, range }: { c: ClientWithStatus; agent: "scout" | "pulse"; what: "Search Console" | "Analytics"; range: RangeId }) {
  return (
    <Main title="Compared with the period before" range={range}>
      <Hero icon={<Emoji name={agent} size={84} />} title={AGENTS[agent]}
        lead={what === "Search Console" ? `${c.name} has no Search Console, so Scout has no search numbers.` : `${c.name} has no Analytics, so Pulse has no visitor numbers.`} />
      <ConnectMissing clientId={c.id} what={what} />
    </Main>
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
