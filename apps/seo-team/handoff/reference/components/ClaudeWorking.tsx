"use client";
import type { ReactNode } from "react";
import { Icon } from "./Icon";

/**
 * The box Claude works in (Business tab, Writing drafts, "Ask Penny to fix").
 * Four beats: idle → thinking (3 real stages from the worker) → arriving → done. Spec: DESIGN_SPEC 8d.
 */
export type WorkState = { kind: "idle" } | { kind: "busy"; stage: 0 | 1 | 2 } | { kind: "ready" } | { kind: "failed" };

export function ClaudeWorking({ state, lines, idleTitle, readyTitle, readyNote, action, again, skeletons = 0, children }: {
  state: WorkState; lines: [string, string, string]; idleTitle?: string; readyTitle: string; readyNote: string;
  action: ReactNode; again: () => void; skeletons?: number; children?: ReactNode;
}) {
  const busy = state.kind === "busy", stage = busy ? state.stage : 0;
  return (
    <div data-cw className={`mt-[18px] rounded-[9px] border bg-sidebar px-3.5 py-3 transition-colors duration-300 ${busy ? "border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <span aria-hidden className="relative grid size-[26px] flex-none place-items-center rounded-[7px] bg-soft text-accent-text">
          <svg viewBox="0 0 30 30" className={`absolute -inset-0.5 size-[30px] transition-opacity duration-300 ${busy ? "opacity-100 [animation:cw-spin_1.6s_linear_infinite]" : "opacity-0"}`}>
            <circle cx="15" cy="15" r="13" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="20 62" strokeLinecap="round" />
          </svg>
          <span className={`grid ${busy ? "[animation:cw-breathe_1.6s_ease-in-out_infinite]" : ""}`}><Icon name="spark" size={14} /></span>
        </span>
        <div className="min-w-0 flex-[1_1_240px]">
          {state.kind === "idle" && <><div className="text-[13px] font-semibold">{idleTitle ?? "Not sure? Claude can write the first draft."}</div><div className="text-xs text-text-muted">It uses everything already saved for this client.</div></>}
          {busy && <>
            <div role="status" aria-live="polite" className="h-5 overflow-hidden">
              <div className="transition-transform duration-[450ms] ease-brand" style={{ transform: `translateY(-${stage * 20}px)` }}>
                {lines.map((l, i) => <div key={l} className={`h-5 text-[13px] font-semibold leading-5 transition-opacity duration-[350ms] ${i === stage ? "opacity-100" : "opacity-0"}`} aria-hidden={i !== stage}>{l}…</div>)}
              </div>
            </div>
            <div className="text-xs text-text-muted">About 20 seconds. You can keep editing.</div></>}
          {state.kind === "ready" && <><div className="text-[13px] font-semibold">{readyTitle}</div><div className="text-xs text-text-muted">{readyNote}</div></>}
          {state.kind === "failed" && <><div className="text-[13px] font-semibold text-bad">Claude could not write this one.</div><div className="text-xs text-text-muted">Nothing was saved. Try again.</div></>}
        </div>
        {state.kind === "idle" && action}
        {busy && <span className="text-xs tabular-nums text-text-muted">{stage + 1} of 3</span>}
        {(state.kind === "ready" || state.kind === "failed") && <button type="button" onClick={again} className="h-8 rounded-control px-2.5 text-[13px] text-text-soft hover:bg-hover">{state.kind === "failed" ? "Try again" : "Draft again"}</button>}
      </div>
      {busy && <div aria-hidden className="mt-3 h-0.5 overflow-hidden rounded-sm bg-line"><span className="block h-full rounded-sm bg-accent transition-[width] duration-[900ms] ease-brand" style={{ width: ["18%", "52%", "84%"][stage] }} /></div>}
      {busy && skeletons > 0 && <div aria-hidden className="mt-3 flex flex-col gap-1.5">
        {Array.from({ length: skeletons }, (_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-lg border border-line bg-card px-3 py-2.5 [animation:cw-rise_.4s_var(--ease-brand)_both]" style={{ animationDelay: `${i * 80}ms` }}>
            <div className="flex-1"><div className="h-[9px] rounded-[5px] bg-line [animation:cw-pulse_1.2s_ease-in-out_infinite]" style={{ width: `${[62, 72, 54][i % 3]}%` }} /><div className="mt-2 h-[7px] rounded-[5px] bg-line [animation:cw-pulse_1.2s_ease-in-out_infinite]" style={{ width: `${80 - (i % 3) * 9}%` }} /></div>
            <div className="h-7 w-16 rounded-control bg-line [animation:cw-pulse_1.2s_ease-in-out_infinite]" />
          </div>))}
      </div>}
      {state.kind === "ready" && children}
    </div>
  );
}

/** One answer card. Pass its index so cards arrive 260ms apart and the text "writes" in. */
export function ArrivingCard({ index, title, sub, kept, onKeep }: { index: number; title: string; sub?: string; kept: boolean; onKeep: () => void }) {
  const delay = { animationDelay: `${index * 260}ms` };
  return (
    <div className="mt-1.5 flex items-center gap-3 rounded-lg border border-line bg-card px-3 py-2.5 [animation:cw-rise_.4s_var(--ease-brand)_both]" style={delay}>
      <div className="min-w-0 flex-1 [animation:cw-write_.6s_cubic-bezier(.3,.7,.2,1)_both]" style={delay}>
        <div className="text-[13px] font-medium">{title}</div>{sub && <div className="mt-0.5 text-xs text-text-muted">{sub}</div>}
      </div>
      <button type="button" aria-pressed={kept} onClick={onKeep}
        className={`flex h-7 items-center gap-1.5 rounded-control border px-2.5 text-xs ${kept ? "border-accent bg-accent text-on-accent [animation:cw-pop_.35s_cubic-bezier(.3,1.6,.5,1)]" : "border-line-strong hover:bg-hover"}`}>
        <Icon name={kept ? "check" : "plus"} size={14} />{kept ? "Kept" : "Keep"}
      </button>
    </div>
  );
}
