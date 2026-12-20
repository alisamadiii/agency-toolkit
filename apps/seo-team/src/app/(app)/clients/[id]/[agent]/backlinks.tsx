import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Icon } from "@/components/Icon";
import { Card, EmptyState, Pill, Summary, table } from "@/components/ui";
import { connectionStates, getSettings, type ClientWithStatus } from "@/lib/data";
import { longDay } from "@/lib/dates";
import { num } from "@/lib/words";
import { backlinksFor, busyJobs, lastFailure } from "@/lib/visibility-data";
import { Tile } from "./ai";
import { AskButton, FailStrip, JobButton } from "./visibility-buttons";

const WEEKDAY = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const monthYear = (day: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${day}T00:00:00Z`));
const page = (p: string) => (p === "/" ? "the home page" : p);

/** Visibility > Backlinks (design spec 7d): other sites that link here. No domain or spam scores: owners cannot act on them. */
export async function Backlinks({ c }: { c: ClientWithStatus }) {
  const [b, conn, s, busy, failed] = await Promise.all([backlinksFor(c.id), connectionStates(), getSettings(), busyJobs(c.id), lastFailure(c.id, "backlinks")]);
  const day = WEEKDAY[s.localWeekday] ?? "Monday";
  const head = <Summary icon="links" who="Atlas" what={`Backlinks, ${b ? `checked ${longDay(b.checkedOn)}` : `checked every ${day}`}`}>Other sites that link to {c.name}. More good links help it rank.</Summary>;
  const refresh = busy.has("backlinks") && <AutoRefresh every={4000} />;

  if (!b) {
    return (
      <>
        {head}{refresh}
        {conn.dataforseo?.ok
          ? <EmptyState icon="links" title={`Atlas reads the links on ${day}.`} action={<JobButton clientId={c.id} kind="backlinks" label="Check now" busy={busy.has("backlinks")} stuck={busy.stuck.has("backlinks")} failed={failed} primary />}>
              The first check has not run yet.
            </EmptyState>
          : <EmptyState icon="links" title="DataForSEO is not set up">{conn.dataforseo?.detail ?? "Set DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD on the worker."} Backlinks stay empty until then.</EmptyState>}
      </>
    );
  }

  const gained = b.sitesBefore === null ? null : b.sites - b.sitesBefore;
  const lost = b.changes.filter((x) => x.kind === "lost").length;
  const deadSites = b.deadTargets.reduce((n, d) => n + d.sites, 0);
  return (
    <>
      {head}{refresh}
      <section aria-label="Backlinks in numbers" className="card grid grid-cols-4 overflow-hidden [&>*+*]:border-l max-[760px]:grid-cols-2 max-[760px]:[&>*:nth-child(odd)]:border-l-0 max-[760px]:[&>*:nth-child(n+3)]:border-t">
        <Tile label="Sites linking here" value={num(b.sites)} sub=""
          change={gained === null ? null : gained > 0 ? { text: `↑ ${gained} this month`, className: "text-good" } : gained < 0 ? { text: `↓ ${-gained} this month`, className: "text-bad" } : { text: "Same as last month", className: "text-text-muted" }} />
        <Tile label="Links in total" value={num(b.links)} sub="from all those sites" />
        <Tile label="Lost this month" value={String(lost)} sub={lost ? "Worth asking for them back" : "None lost"} tone={lost ? "text-warn" : undefined} />
        <Tile label="Links to dead pages" value={String(deadSites)} sub={deadSites ? "Fixer can redirect them" : "None"} tone={deadSites ? "text-warn" : undefined} />
      </section>
      <div className="flex flex-wrap items-start gap-5">
        <Card title="New and lost links" note="Last 30 days" className="min-w-0 flex-[2_1_480px]" action={<JobButton clientId={c.id} kind="backlinks" label="Check now" busy={busy.has("backlinks")} stuck={busy.stuck.has("backlinks")} failed={failed} compact />}>
          <FailStrip busy={busy.has("backlinks")} stuck={busy.stuck.has("backlinks")} failed={failed} />
          {b.changes.length === 0 ? <p className="px-4 py-4 text-[13px] text-text-muted">No new or lost links in the last 30 days.</p> : (
            <ul>
              {b.changes.map((x) => (
                <li key={`${x.kind}${x.site}${x.seenOn}`} className="flex items-start gap-3 border-b border-line px-4 py-3 last:border-b-0">
                  <Pill tone={x.kind === "new" ? "good" : "bad"}>{x.kind === "new" ? "New" : "Lost"}</Pill>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px]">{x.site}</div>
                    <div className="text-xs text-text-muted [overflow-wrap:anywhere]">{x.kind === "new" ? "Links to" : "Was linking to"} {page(x.target)} · {x.counts ? "Counts for Google" : "Does not count for Google"}</div>
                  </div>
                  <span className="flex-none text-xs text-text-muted">{longDay(x.seenOn)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          {b.deadTargets.length > 0 && (
            <Card title="Links to dead pages">
              <ul className="px-4">
                {b.deadTargets.map((d) => (
                  <li key={d.path} className="flex items-start gap-2.5 border-b border-line py-3 last:border-b-0">
                    <span className="mt-0.5 flex-none text-warn"><Icon name="alert" size={14} label="Dead page" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] [overflow-wrap:anywhere]">{d.path}</div>
                      <div className="text-xs text-text-muted">{d.sites === 1 ? "1 site links" : `${d.sites} sites link`} here{d.to ? ` · Send to ${d.to}` : ""}</div>
                    </div>
                    <AskButton clientId={c.id} who="Fixer" item={{ kind: "dead", path: d.path }} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="Sites with the most links">
            {b.top.length === 0 ? <p className="px-4 py-4 text-[13px] text-text-muted">No sites link here yet.</p> : (
              <>
                <table className={`${table.wrap} table-fixed`}>
                  <thead>
                    <tr className={table.headRow}>
                      <th scope="col" className="text-left">Site</th>
                      <th scope="col" className="w-[64px] text-right">Links</th>
                      <th scope="col" className="w-[76px] text-left">Counts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.top.map((t) => (
                      <tr key={t.site} className={table.row}>
                        <td className="min-w-0"><div className="truncate">{t.site}</div>{t.since && <div className="text-xs text-text-muted">Since {monthYear(t.since)}</div>}</td>
                        <td className="text-right tabular-nums">{num(t.links)}</td>
                        <td className={t.counts ? "text-good" : "text-text-muted"}>{t.counts ? "Yes" : "No"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="border-t border-line px-4 py-2.5 text-xs text-text-muted">&ldquo;Counts&rdquo; means Google gives the link weight. Many social links don&apos;t count.</p>
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
