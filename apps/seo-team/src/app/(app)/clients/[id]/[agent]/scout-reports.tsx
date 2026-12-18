"use client";
import { useState } from "react";
import { firstDir, sortRows, type Sort, type SortKey } from "@/lib/sort-rows";
import { num, pct } from "@/lib/words";

export type Report = { label: string; head: string; rows: { name: string; clicks: number; seen: number; position: number }[] };

const spot = (p: number) => {
  const r = Math.round(p);
  return { text: String(r), className: r > 20 ? "text-red" : r > 10 ? "text-amber" : "" };
};

/** Six tabs over Search Console's tables. 10 rows, then "Show more". */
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
          className={`press -mx-1.5 inline-flex min-h-9 items-center gap-1 rounded-row px-1.5 font-normal ${on ? "text-text" : "text-text-muted"} ${right ? "flex-row-reverse" : ""}`}>
          {label}
          <span aria-hidden className={`text-xs ${on ? "" : "opacity-0"}`}>{on && sort.dir === "asc" ? "↑" : "↓"}</span>
        </button>
      </th>
    );
  };
  return (
    <section aria-label="Search Console reports" className="rounded-card bg-card px-5 pt-2.5 pb-2">
      <div role="group" aria-label="Report" className="-mx-2.5 flex gap-1 no-scrollbar overflow-x-auto">
        {reports.map((x, i) => (
          <button key={x.label} type="button" aria-pressed={i === tab} onClick={() => { setTab(i); setMore(false); }}
            className={`press min-h-11 flex-none rounded-row px-4 text-[0.9375rem] font-medium whitespace-nowrap ${i === tab ? "bg-selected" : ""}`}>{x.label}</button>
        ))}
      </div>
      {r.rows.length === 0 ? <p className="py-5 text-text-muted">Nothing here yet for these dates.</p> : (
        <table className="w-full border-separate border-spacing-0 text-[0.9375rem] max-[760px]:text-sm [&_tbody_tr:last-child>*]:border-b-0">
          <thead>
            <tr className="[&>th]:border-b [&>th]:border-line [&>th]:pt-2 [&>th]:pb-1.5 [&>th]:font-normal [&>th]:text-text-muted">
              {head("name", r.head, false, "w-[40%]")}
              {head("clicks", "Clicks", true, "w-[14%]")}
              {head("seen", "Seen", true, "w-[16%]")}
              {head("ctr", "CTR", true, "w-[14%]")}
              {head("spot", "Spot", true, "w-[16%]")}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => {
              const s = spot(row.position);
              return (
                <tr key={`${row.name}-${i}`} className="[&>*]:border-b [&>*]:border-line [&>*]:py-[13px]">
                  <th scope="row" className="pr-2 text-left font-medium [overflow-wrap:anywhere]">{row.name}</th>
                  <td className="text-right tabular-nums">{num(row.clicks)}</td>
                  <td className="text-right tabular-nums">{num(row.seen)}</td>
                  <td className="text-right tabular-nums">{row.seen ? pct((row.clicks / row.seen) * 100) : "–"}</td>
                  <td className="text-right tabular-nums"><span className={s.className}>{row.seen ? s.text : "–"}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {r.rows.length > 10 && (
        <button type="button" onClick={() => setMore(!more)} className="press mt-3 min-h-11 rounded-[22px] bg-selected px-5 font-medium">
          {more ? "Show fewer" : `Show ${num(r.rows.length - 10)} more`}
        </button>
      )}
      <p className="mt-1 mb-3 text-sm text-text-muted">Seen means how often it showed up in Google. CTR is the share of those that got a click.</p>
    </section>
  );
}
