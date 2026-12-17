import Link from "next/link";
import { ClientLogo, Emoji } from "@/components/controls";
import { Hero, Main, Note, SectionTitle, Suggestions } from "@/components/page/Main";
import { gaTotalsFor, getClients, getSettings, gscFor, mapsSpots, suggestionRows, teamNotice } from "@/lib/data";
import { greeting, longToday, shortDay, wallClock } from "@/lib/dates";
import { monthlyFor } from "@/lib/local-data";
import { MonthTasks } from "./month-tasks";
import { num, parseRange, shortMove, STATUS, teamSummary, toneClass, type Move } from "@/lib/words";

export const metadata = { title: "Dashboard · SEO Team" };

type Cell = { value: string; move?: Move };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseRange((await searchParams).range);
  const [clients, s] = await Promise.all([getClients(), getSettings()]);
  const ids = clients.map((c) => c.id);
  const [ga, rowsAll, notice, spots, month] = await Promise.all([gaTotalsFor(ids, range), suggestionRows({}, true), teamNotice(ids), mapsSpots(ids), monthlyFor(clients)]);
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(month.month.slice(5, 7)) - 1];
  const now = new Date();

  const rows = clients.map((c) => {
    const g = c.status === "setting_up" ? null : gscFor(c, range);
    const a = c.status === "setting_up" ? undefined : ga.get(c.id);
    return { c, g, a };
  });

  // Totals for all clients together. Before is only shown when every client can compare.
  const sum = (xs: (number | null | undefined)[]) => xs.reduce<number>((t, x) => t + (x ?? 0), 0);
  const withG = rows.filter((r) => r.g), withA = rows.filter((r) => r.a?.now);
  const clicksBefore = withG.every((r) => r.g!.before) ? sum(withG.map((r) => r.g!.before!.clicks)) : null;
  const visitorsBefore = withA.every((r) => r.a!.before) ? sum(withA.map((r) => r.a!.before!.visitors)) : null;
  const tracked = withA.filter((r) => r.a!.now!.leads !== null);
  const leadsBefore = tracked.every((r) => r.a!.before) ? sum(tracked.map((r) => r.a!.before!.leads)) : null;
  const waiting = sum(clients.map((c) => c.open.length));
  const lastDays = withG.map((r) => r.g!.lastDay).sort();

  const totals: { label: string; cell: Cell }[] = [
    { label: "Google clicks", cell: withG.length ? { value: num(sum(withG.map((r) => r.g!.now.clicks))), move: shortMove(sum(withG.map((r) => r.g!.now.clicks)), clicksBefore) } : { value: "–", move: { text: "No Search Console yet", tone: "none" } } },
    { label: "Visitors", cell: withA.length ? { value: num(sum(withA.map((r) => r.a!.now!.visitors))), move: shortMove(sum(withA.map((r) => r.a!.now!.visitors)), visitorsBefore) } : { value: "–", move: { text: "No Analytics yet", tone: "none" } } },
    { label: "Calls and forms", cell: tracked.length ? { value: num(sum(tracked.map((r) => r.a!.now!.leads))), move: shortMove(sum(tracked.map((r) => r.a!.now!.leads)), leadsBefore) } : { value: "Not tracked", move: { text: "Set up calls and forms in Analytics", tone: "none" } } },
    { label: "Waiting for your OK", cell: { value: num(waiting), move: { text: "Suggestions to read", tone: "none" } } },
  ];

  return (
    <Main title={longToday(now, s.timeZone)} range={range}>
      <Hero icon={<Emoji name="sunny" size={84} />} title={`${greeting(wallClock(now, s.timeZone).hour)}, ${s.ownerName}`}
        lead={teamSummary(clients.map((c) => ({ name: c.name, status: c.status })))} />

      <section aria-label="All clients together" className="grid grid-cols-4 gap-4 max-[760px]:grid-cols-2 max-[760px]:gap-2.5">
        {totals.map((t) => (
          <div key={t.label} className="min-w-0 rounded-card bg-card px-5 py-[18px] leading-[1.25] max-[760px]:px-3.5">
            <div className="text-[0.9375rem] text-text-soft">{t.label}</div>
            <div className={`my-1 font-bold tracking-[-0.02em] tabular-nums ${t.cell.value === "Not tracked" ? "text-[1.625rem] leading-[2.8125rem]" : "text-4xl max-[760px]:text-[26px]"}`}>{t.cell.value}</div>
            {t.cell.move && <div className={`text-[0.9375rem] ${t.cell.move.tone === "none" ? "text-text-muted" : toneClass[t.cell.move.tone]}`}>{t.cell.move.text}</div>}
          </div>
        ))}
      </section>

      {month.rows.length > 0 && (
        <section aria-label="This month">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
            <SectionTitle>This month</SectionTitle>
            <span className={month.daysLeft <= 7 ? "text-amber" : "text-text-muted"}>{MONTH} · {month.daysLeft === 1 ? "last day" : `${month.daysLeft} days left`}</span>
          </div>
          <div className="rounded-card bg-card px-5 py-1">
            {month.rows.map((r) => <MonthTasks key={r.id} row={r} />)}
          </div>
          <Note>These start again on the 1st. Last month stays saved.</Note>
        </section>
      )}

      <section>
        <SectionTitle>Your clients</SectionTitle>
        <div className="rounded-card bg-card px-5 py-1.5">
          {clients.length === 0 ? (
            <p className="py-[22px] text-text-soft">Add your first client with <strong className="font-semibold text-text">Add client</strong>. The team reads its Google data the same day.</p>
          ) : (
            <table className="w-full border-separate border-spacing-0 [&_tbody_tr:last-child>*]:border-b-0">
              <thead>
                <tr className="text-[0.9375rem] [&>th]:border-b [&>th]:border-line [&>th]:py-3 [&>th]:font-normal [&>th]:text-text-muted">
                  <th scope="col" className="w-[30%] text-left">Client</th>
                  <th scope="col" className="w-[14%] text-right">Google clicks</th>
                  <th scope="col" className="w-[12%] text-right max-[760px]:hidden">Visitors</th>
                  <th scope="col" className="w-[14%] text-right max-[760px]:hidden">Calls and forms</th>
                  <th scope="col" className="w-[12%] text-right max-[760px]:hidden">Maps spot</th>
                  <th scope="col" className="w-[18%] text-right">To approve</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ c, g, a }) => {
                  const setup = c.status === "setting_up";
                  const visitors: Cell = a?.now ? { value: num(a.now.visitors), move: shortMove(a.now.visitors, a.before?.visitors ?? null) } : { value: setup ? "" : "–" };
                  const leads: Cell = a?.now ? (a.now.leads === null ? { value: "Not tracked" } : { value: num(a.now.leads), move: shortMove(a.now.leads, a.before?.leads ?? null) }) : { value: setup ? "" : "–" };
                  const clicks: Cell = g ? { value: num(g.now.clicks), move: shortMove(g.now.clicks, g.before?.clicks ?? null) } : { value: setup ? "" : "–" };
                  return (
                    <tr key={c.id} className="[&>*]:border-b [&>*]:border-line">
                      <th scope="row" className="py-2 pr-2 text-left font-normal">
                        <Link href={`/clients/${c.id}/sunny`} className="press flex min-h-[52px] items-center gap-3 rounded-tile py-1 pr-3 pl-1 text-left leading-[1.3]">
                          <ClientLogo src={c.logoPath} size={44} keepSpace />
                          <span className="min-w-0">
                            <span className="line-clamp-2 font-semibold break-words">{c.name}</span>
                            <span className={`text-[0.9375rem] ${STATUS[c.status].className}`}>{STATUS[c.status].label}</span>
                          </span>
                        </Link>
                      </th>
                      <NumCell cell={clicks} />
                      <NumCell cell={visitors} hideOnPhone />
                      <NumCell cell={leads} hideOnPhone />
                      {spots.has(c.id)
                        ? <td className="py-2.5 text-right font-semibold tabular-nums max-[760px]:hidden">{spots.get(c.id)! > 20 ? "20+" : spots.get(c.id)!.toFixed(1)}</td>
                        : <td className="py-2.5 text-right text-[0.9375rem] text-text-muted max-[760px]:hidden">{setup ? "" : "Not set up"}</td>}
                      <td className="py-2.5 text-right font-semibold tabular-nums">{setup ? "" : num(c.open.length)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {clients.length > 0 && (
          <Note>
            <span className="max-[760px]:hidden">Maps spot is the average Google Maps position across the searches Atlas follows. </span>
            {lastDays.length ? `Google data to ${shortDay(lastDays[0])}.` : "No Google data yet."}
          </Note>
        )}
      </section>

      <div className="flex flex-wrap items-start gap-x-6 gap-y-7">
        <Suggestions title="Do these first" rows={rowsAll} show={5} notice={notice} />
      </div>
    </Main>
  );
}

function NumCell({ cell, hideOnPhone }: { cell: Cell; hideOnPhone?: boolean }) {
  const words = !/\d/.test(cell.value);
  return (
    <td className={`py-2.5 text-right tabular-nums ${hideOnPhone ? "max-[760px]:hidden" : ""}`}>
      <span className={`block ${words ? "text-[0.9375rem] text-text-muted" : "font-semibold"}`}>{cell.value}</span>
      {cell.move && <span className={`block text-sm whitespace-nowrap ${cell.move.tone === "none" ? "text-text-muted" : toneClass[cell.move.tone]}`}>{cell.move.text}</span>}
    </td>
  );
}
