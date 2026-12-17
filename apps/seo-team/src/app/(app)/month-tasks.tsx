"use client";
import Link from "next/link";
import { useTransition } from "react";
import { toggleStep } from "@/app/actions/local";
import { ClientLogo } from "@/components/controls";
import type { StepView } from "@/lib/local-seo";
import { Circle } from "./clients/[id]/local/shared";

type Row = { id: string; name: string; logo: string | null; steps: StepView[]; done: number; of: number };

/** One client's monthly tasks. Yours tick here; the ones Google checks show what it found. */
export function MonthTasks({ row }: { row: Row }) {
  const full = row.done === row.of;
  const open = row.steps.filter((s) => s.state !== "done");
  return (
    <div className="border-line py-3.5 [&+&]:border-t">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ClientLogo src={row.logo} size={32} />
        <span className="min-w-0 flex-1 truncate font-semibold">{row.name}</span>
        <span className={`font-semibold tabular-nums ${full ? "text-green" : ""}`}>{full ? "✓ " : ""}{row.done} of {row.of} done</span>
        <Link href={`/clients/${row.id}/local`} className="press flex min-h-11 items-center rounded-row px-2.5 text-[0.9375rem] whitespace-nowrap text-blue-text">Open Local SEO</Link>
      </div>
      {open.length > 0 && <ul className="mt-1">{open.map((s) => <Task key={s.id} clientId={row.id} step={s} />)}</ul>}
    </div>
  );
}

function Task({ clientId, step }: { clientId: string; step: StepView }) {
  const [pending, start] = useTransition();
  return (
    <li className="flex items-center gap-1.5">
      {step.tickable ? (
        <button type="button" role="checkbox" aria-checked={false} aria-label={step.title} disabled={pending} onClick={() => start(() => toggleStep(clientId, step.id))}
          className="press -ml-[9px] grid size-11 flex-none place-items-center rounded-full"><Circle state={step.state} /></button>
      ) : (
        <span role="img" aria-label={step.state === "waiting" ? "Waiting" : "Checked by itself"} className="-ml-[9px] grid size-11 flex-none place-items-center"><Circle state={step.state} /></span>
      )}
      <span className="min-w-0 flex-1 leading-[1.3]">
        <span className={step.state === "waiting" ? "text-text-muted" : ""}>{step.title}</span>
        {(step.found || step.checkedBy) && <span className="block text-sm text-text-muted">{[step.found, step.checkedBy].filter(Boolean).join(" ")}</span>}
      </span>
    </li>
  );
}
