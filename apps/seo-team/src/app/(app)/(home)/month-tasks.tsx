"use client";
import Link from "next/link";
import { useOptimistic } from "react";
import { useAction } from "@/components/page/Toast";
import { toggleStep } from "@/app/actions/local";
import { ClientLogo } from "@/components/controls";
import { Card } from "@/components/ui";
import type { StepView } from "@/lib/local-seo";
import { MONTH_STEPS } from "@/lib/month";
import { Circle } from "../clients/[id]/local/shared";

export type MonthRow = { id: string; name: string; logo: string | null; steps: StepView[] };

/**
 * "This month" (design spec 5b): one row per client, one column per monthly step. The same rows as the "Every month"
 * group on Local SEO. Rows keep the Clients table's order and never move when something is ticked.
 */
export function MonthGrid({ rows, monthName, daysLeft }: { rows: MonthRow[]; monthName: string; daysLeft: number }) {
  const [list, tick] = useOptimistic(rows, (cur, { client, step }: { client: string; step: string }) =>
    cur.map((r) => (r.id !== client ? r : { ...r, steps: r.steps.map((s) => (s.id === step ? { ...s, state: s.state === "done" ? "open" : "done" } as StepView : s)) })));
  const [, start] = useAction();
  const done = list.reduce((n, r) => n + r.steps.filter((s) => s.state === "done").length, 0);
  const of = list.reduce((n, r) => n + r.steps.length, 0);
  const left = daysLeft === 0 ? "last day" : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
  return (
    <Card label="This month">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 border-b border-line px-4 py-2.5">
        <div>
          <h2 className="text-sm font-semibold">This month</h2>
          <div className="text-xs text-text-muted">{monthName} · {left}</div>
        </div>
        <span className="text-xs text-text-muted tabular-nums">{done} of {of} done</span>
      </div>
      <table className="w-full border-separate border-spacing-0 text-[13px] [&_tbody_tr:last-child>*]:border-b-0">
        <thead>
          <tr className="[&>th]:border-b [&>th]:border-line [&>th]:py-2.5 [&>th]:text-xs [&>th]:font-medium [&>th]:text-text-muted">
            <th scope="col" className="px-4 text-left max-[760px]:px-3">Client</th>
            {MONTH_STEPS.map((m) => <th key={m.id} scope="col" title={m.title} className="px-1 text-center max-[760px]:px-0 max-[760px]:text-[11px]">{m.short}</th>)}
            <th scope="col" className="px-4 text-right max-[760px]:hidden">Done</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const n = r.steps.filter((s) => s.state === "done").length;
            return (
              <tr key={r.id} className="hover:bg-hover [&>*]:border-b [&>*]:border-line">
                <th scope="row" className="px-4 py-2 text-left font-normal max-[760px]:px-3">
                  <Link href={`/clients/${r.id}/local`} className="flex min-w-0 items-center gap-2.5 hover:underline">
                    <span className="max-[760px]:hidden"><ClientLogo src={r.logo} size={18} keepSpace /></span>
                    <span className="line-clamp-2 break-words max-[760px]:block max-[760px]:max-w-[96px] max-[760px]:truncate">{r.name}</span>
                  </Link>
                </th>
                {MONTH_STEPS.map((m) => {
                  const s = r.steps.find((x) => x.id === m.id);
                  if (!s) return <td key={m.id} />;
                  const note = `${m.title}, ${r.name}: ${s.state === "done" ? "done" : s.state === "waiting" ? "waiting for Google" : "not done"}${s.found ? `. ${s.found.replace(/\.$/, "")}` : ""}`;
                  return (
                    <td key={m.id} className="px-1 py-1.5 text-center max-[760px]:px-0">
                      {s.tickable ? (
                        <button type="button" role="checkbox" aria-checked={s.state === "done"} aria-label={note} title={note}
                          onClick={() => start(async () => { tick({ client: r.id, step: s.id }); await toggleStep(r.id, s.id); })}
                          className="press mx-auto grid size-8 max-[760px]:size-7 place-items-center rounded-control hover:bg-selected"><Circle state={s.state} size={22} /></button>
                      ) : (
                        // Checked by Google or the team: not a button.
                        <span role="img" aria-label={note} title={note} className="mx-auto grid size-8 max-[760px]:size-7 place-items-center"><Circle state={s.state} size={22} /></span>
                      )}
                    </td>
                  );
                })}
                <td className="px-4 text-right tabular-nums max-[760px]:hidden">{n}/{r.steps.length}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5 text-xs text-text-muted">
        <span className="inline-flex items-center gap-1.5"><Circle state="done" size={14} />Done</span>
        <span className="inline-flex items-center gap-1.5"><Circle state="auto" size={14} />Checked by Google or the team</span>
        <span className="inline-flex items-center gap-1.5"><Circle state="open" size={14} />Tick it yourself</span>
        <span className="ml-auto max-[760px]:ml-0">Starts again on the 1st. Last month stays saved.</span>
      </div>
    </Card>
  );
}
