"use client";
import { useState } from "react";
import { firstDir, sortRows, type Sort, type SortKey } from "@/lib/sort-rows";
import { Segmented } from "@/components/controls";
import { table } from "@/components/ui";
import { num, pct } from "@/lib/words";

export type Report = { label: string; head: string; rows: { name: string; clicks: number; seen: number; position: number }[] };

const spot = (p: number) => {
  const r = Math.round(p);
  return { text: String(r), className: r > 20 ? "text-bad" : r > 10 ? "text-warn" : "" };
};

/** Six reports over Search Console's tables, picked with a segmented control. 10 rows, then "Show more". */
export function ScoutReports({ reports }: { reports: Report[] }) {
  const [tab, setTab] = useState(0);
  const [more, setMore] = useState(false);
  const [sort, setSort] = useState<Sort | null>(null); // null: Google's order, most clicks first
  const r = reports[tab];
  const sorted = sort ? sortRows(r.rows, sort) : r.rows;
  const shown = more ? sorted : sorted.slice(0, 10);
  const pick = (key: SortKey) => setSort(sort?.key === key ? { key, dir: sort.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir(key) });
  const head = (key: SortKey, label: string, right: boolean, width: string) => {
    const on = sort?.key === key;
    return (
      <th scope="col" className={`${width} ${right ? "text-right" : "text-left"}`} aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
        <button type="button" onClick={() => pick(key)} title={`Sort by ${label}`}
          className={`press -mx-1.5 inline-flex min-h-7 items-center gap-1 rounded-control px-1.5 font-medium hover:text-text ${on ? "text-text" : "text-text-muted"} ${right ? "flex-row-reverse" : ""}`}>
          {label}
          <span aria-hidden className={`text-xs ${on ? "" : "opacity-0"}`}>{on && sort.dir === "asc" ? "↑" : "↓"}</span>
        </button>
      </th>
    );
  };
  return (
    <section aria-label="Search Console reports" className="card min-w-0 overflow-hidden">
      <div className="no-scrollbar overflow-x-auto border-b border-line px-4 py-2.5">
        <Segmented label="Report" value={String(tab)} options={reports.map((x, i) => ({ id: String(i), label: x.label }))}
          onChange={(id) => { setTab(Number(id)); setMore(false); }} />
      </div>
      {r.rows.length === 0 ? <p className="px-4 py-4 text-[13px] text-text-muted">Nothing here yet for these dates.</p> : (
        <table className={table.wrap}>
          <thead>
            <tr className={table.headRow}>
              {head("name", r.head, false, "w-[40%]")}
              {head("clicks", "Clicks", true, "w-[14%]")}
              {head("seen", "Seen", true, "w-[16%]")}
              {head("ctr", "CTR", true, "w-[14%] max-[760px]:hidden")}
              {head("spot", "Position", true, "w-[16%]")}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => {
              const s = spot(row.position);
              return (
                <tr key={`${row.name}-${i}`} className={table.row}>
                  <th scope="row" className="text-left font-normal [overflow-wrap:anywhere]">{row.name}</th>
                  <td className="text-right tabular-nums">{num(row.clicks)}</td>
                  <td className="text-right tabular-nums">{num(row.seen)}</td>
                  <td className="text-right tabular-nums max-[760px]:hidden">{row.seen ? pct((row.clicks / row.seen) * 100) : "–"}</td>
                  <td className="text-right tabular-nums"><span className={s.className}>{row.seen ? s.text : "–"}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {r.rows.length > 10 && (
        <div className="border-t border-line px-4 py-2.5">
          <button type="button" onClick={() => setMore(!more)} className="link">{more ? "Show fewer" : `Show ${num(r.rows.length - 10)} more`}</button>
        </div>
      )}
      <p className="border-t border-line px-4 py-2.5 text-xs text-text-muted">Seen means how often it showed up in Google. CTR is the share of those that got a click.</p>
    </section>
  );
}
