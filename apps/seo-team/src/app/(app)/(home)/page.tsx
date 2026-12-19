import Link from "next/link";
import { ClientLogo } from "@/components/controls";
import { Main, Note, Suggestions } from "@/components/page/Main";
import { AddClient } from "@/components/shell/AddClient";
import { Card, NumberRow, PageTitle, Summary, table } from "@/components/ui";
import { gaTotalsFor, getClients, getFoundSites, getSettings, gscFor, mapsSpots, suggestionRows, teamNotice } from "@/lib/data";
import { greeting, longToday, shortDay, wallClock } from "@/lib/dates";
import { monthlyFor } from "@/lib/local-data";
import { businessProgress } from "@/lib/business-data";
import { MonthGrid } from "./month-tasks";
import { num, parseRange, shortMove, STATUS, teamSummary, toneClass, type Move } from "@/lib/words";

export const metadata = { title: "Dashboard · SEO Team" };

type Cell = { value: string; move?: Move };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = parseRange((await searchParams).range);
  const [clients, s, sites] = await Promise.all([getClients(), getSettings(), getFoundSites()]);
  const ids = clients.map((c) => c.id);
  const [ga, rowsAll, notice, spots, month, biz] = await Promise.all([gaTotalsFor(ids, range), suggestionRows({}, true), teamNotice(ids), mapsSpots(ids), monthlyFor(clients), businessProgress(clients)]);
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

  const lastCheck = clients.flatMap((c) => c.collects.filter((r) => r.ok && r.endedAt)).sort((x, y) => y.endedAt!.getTime() - x.endedAt!.getTime())[0]?.endedAt;
  const at = lastCheck ? `, ${new Intl.DateTimeFormat("en-US", { timeZone: s.timeZone, hour: "numeric", minute: "2-digit" }).format(lastCheck)}` : "";

  return (
    <Main crumbs={[{ label: "SEO Team" }, { label: "Dashboard" }]} context={longToday(now, s.timeZone)} range={range}>
      <PageTitle>{`${greeting(wallClock(now, s.timeZone).hour)}, ${s.ownerName}`}</PageTitle>
      <Summary icon="sunny" who="Sunny" what={`Morning summary${at}`}>{teamSummary(clients.map((c) => ({ name: c.name, status: c.status })))}</Summary>

      <NumberRow label="All clients together" cells={totals.map((t) => ({
        label: t.label, value: t.cell.value,
        change: t.cell.move && { text: t.cell.move.text, className: t.cell.move.tone === "none" ? "text-text-muted" : toneClass[t.cell.move.tone] },
      }))} />

      <Suggestions title="Do these first" rows={rowsAll} show={5} notice={notice} />

      <Card title="Clients" action={<AddClient {...sites} variant="button" />}>
        {clients.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-text-soft">Add your first client with <strong className="font-semibold text-text">Add client</strong>. The team reads its Google data the same day.</p>
        ) : (
          <table className={table.wrap}>
            <thead>
              <tr className={table.headRow}>
                <th scope="col" className="w-[30%] text-left">Client</th>
                <th scope="col" className="w-[14%] text-right">Google clicks</th>
                <th scope="col" className="w-[12%] text-right max-[760px]:hidden">Visitors</th>
                <th scope="col" className="w-[14%] text-right max-[760px]:hidden">Calls and forms</th>
                <th scope="col" className="w-[10%] text-right max-[760px]:hidden">Maps spot</th>
                <th scope="col" className="w-[10%] text-right max-[1000px]:hidden">Business</th>
                <th scope="col" className="w-[10%] text-right">To approve</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, g, a }) => {
                const setup = c.status === "setting_up";
                const visitors: Cell = a?.now ? { value: num(a.now.visitors), move: shortMove(a.now.visitors, a.before?.visitors ?? null) } : { value: setup ? "" : "–" };
                const leads: Cell = a?.now ? (a.now.leads === null ? { value: "Not tracked" } : { value: num(a.now.leads), move: shortMove(a.now.leads, a.before?.leads ?? null) }) : { value: setup ? "" : "–" };
                const clicks: Cell = g ? { value: num(g.now.clicks), move: shortMove(g.now.clicks, g.before?.clicks ?? null) } : { value: setup ? "" : "–" };
                return (
                  <tr key={c.id} className={table.row}>
                    <th scope="row" className="text-left font-normal">
                      <Link href={`/clients/${c.id}/overview`} className="flex min-w-0 items-center gap-2.5 leading-[1.3] hover:underline">
                        <ClientLogo src={c.logoPath} size={24} keepSpace />
                        <span className="min-w-0">
                          <span className="line-clamp-2 font-medium break-words">{c.name}</span>
                          <span className={`text-xs ${STATUS[c.status].className}`}>{STATUS[c.status].label}</span>
                        </span>
                      </Link>
                    </th>
                    <NumCell cell={clicks} />
                    <NumCell cell={visitors} hideOnPhone />
                    <NumCell cell={leads} hideOnPhone />
                    {spots.has(c.id)
                      ? <td className="text-right tabular-nums max-[760px]:hidden">{spots.get(c.id)! > 20 ? "20+" : spots.get(c.id)!.toFixed(1)}</td>
                      : <td className="text-right text-xs text-text-muted max-[760px]:hidden">{setup ? "" : "Not set up"}</td>}
                    <td className="text-right tabular-nums max-[1000px]:hidden">
                      <Link href={`/clients/${c.id}/business`} className={`hover:underline ${biz.get(c.id) === 7 ? "text-good" : ""}`}>{biz.get(c.id) === 7 ? "✓ " : ""}{biz.get(c.id) ?? 0}/7</Link>
                    </td>
                    <td className="text-right tabular-nums">{setup ? "" : num(c.open.length)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      {clients.length > 0 && (
        <Note>
          <span className="max-[760px]:hidden">Maps spot is the average Google Maps position across the searches Atlas follows. </span>
          {lastDays.length ? `Google data to ${shortDay(lastDays[0])}.` : "No Google data yet."}
        </Note>
      )}

      {month.rows.length > 0 && <MonthGrid rows={month.rows} monthName={MONTH} daysLeft={month.daysLeft} />}
    </Main>
  );
}

function NumCell({ cell, hideOnPhone }: { cell: Cell; hideOnPhone?: boolean }) {
  const words = !/\d/.test(cell.value);
  return (
    <td className={`text-right tabular-nums ${hideOnPhone ? "max-[760px]:hidden" : ""}`}>
      <span className={`block ${words ? "text-xs text-text-muted" : ""}`}>{cell.value}</span>
      {cell.move && <span className={`block text-xs whitespace-nowrap ${cell.move.tone === "none" ? "text-text-muted" : toneClass[cell.move.tone]}`}>{cell.move.text}</span>}
    </td>
  );
}
