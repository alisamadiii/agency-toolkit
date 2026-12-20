"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

/**
 * The box Claude works in (Business tab, Writing drafts, "Ask Penny to fix"). Design spec 8d.
 * Four beats: idle → thinking (the 3 real stages the worker writes to the job) → arriving → done. No timers here:
 * the line changes only when the job's stage changes.
 */
export type WorkState = { kind: "idle" } | { kind: "busy"; stage: 0 | 1 | 2 } | { kind: "ready" } | { kind: "failed"; note?: string | null };

export function ClaudeWorking({ state, lines, idleTitle, idleNote, readyTitle, readyNote, action, again, skeletons = 0, below, children }: {
  state: WorkState; lines: readonly [string, string, string] | readonly string[]; idleTitle?: string; idleNote?: string; readyTitle: string; readyNote: string;
  action: ReactNode; again: () => void; skeletons?: number; below?: ReactNode; children?: ReactNode;
}) {
  const busy = state.kind === "busy", stage = busy ? state.stage : 0;
  return (
    <div data-cw className={`rounded-[9px] border bg-sidebar px-3.5 py-3 transition-colors duration-300 ${busy ? "border-[color-mix(in_srgb,var(--accent)_35%,var(--line))]" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <span aria-hidden className="relative grid size-[26px] flex-none place-items-center rounded-[7px] bg-accent-soft text-accent-text">
          <svg viewBox="0 0 30 30" className={`absolute -inset-0.5 size-[30px] transition-opacity duration-300 ${busy ? "opacity-100 [animation:cw-spin_1.6s_linear_infinite]" : "opacity-0"}`}>
            <circle cx="15" cy="15" r="13" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="20 62" strokeLinecap="round" />
          </svg>
          <span className={`grid ${busy ? "[animation:cw-breathe_1.6s_ease-in-out_infinite]" : ""}`}><Icon name="spark" size={14} /></span>
        </span>
        <div className="min-w-0 flex-[1_1_240px]">
          {state.kind === "idle" && <><div className="text-[13px] font-semibold">{idleTitle ?? "Not sure? Claude can write the first draft."}</div><div className="text-xs text-text-muted">{idleNote ?? "It uses everything already saved for this client."}</div></>}
          {busy && <>
            <div role="status" aria-live="polite" className="h-5 overflow-hidden">
              <div className="transition-transform duration-[450ms] ease-brand" style={{ transform: `translateY(-${stage * 20}px)` }}>
                {lines.map((l, i) => <div key={l} className={`h-5 truncate text-[13px] font-semibold leading-5 transition-opacity duration-[350ms] ${i === stage ? "opacity-100" : "opacity-0"}`} aria-hidden={i !== stage}>{l}…</div>)}
              </div>
            </div>
            <div className="text-xs text-text-muted">About 20 seconds. You can keep editing.</div></>}
          {state.kind === "ready" && <div role="status"><div className="text-[13px] font-semibold">{readyTitle}</div><div className="text-xs text-text-muted">{readyNote}</div></div>}
          {state.kind === "failed" && <div role="status"><div className="text-[13px] font-semibold">Claude could not write this one.</div><div className="text-xs text-text-muted">{state.note ?? "Nothing was saved."} Try again.</div></div>}
        </div>
        {state.kind === "idle" && action}
        {busy && <span className="text-xs tabular-nums text-text-muted">{stage + 1} of 3</span>}
        {(state.kind === "ready" || state.kind === "failed") && <button type="button" onClick={again} className="btn btn-quiet">{state.kind === "failed" ? "Try again" : "Draft again"}</button>}
      </div>
      {busy && <div aria-hidden className="mt-3 h-0.5 overflow-hidden rounded-sm bg-line"><span className="block h-full rounded-sm bg-accent transition-[width] duration-[900ms] ease-brand" style={{ width: ["18%", "52%", "84%"][stage] }} /></div>}
      {busy && skeletons > 0 && <div aria-hidden className="mt-3 flex flex-col gap-1.5">
        {Array.from({ length: skeletons }, (_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-lg border border-line bg-card px-3 py-2.5 [animation:cw-rise_.4s_var(--ease-brand)_both]" style={{ animationDelay: `${i * 80}ms` }}>
            <div className="flex-1"><div className="h-[9px] rounded-[5px] bg-line [animation:cw-pulse_1.2s_ease-in-out_infinite]" style={{ width: `${[62, 72, 54][i % 3]}%` }} /><div className="mt-2 h-[7px] rounded-[5px] bg-line [animation:cw-pulse_1.2s_ease-in-out_infinite]" style={{ width: `${80 - (i % 3) * 9}%` }} /></div>
            <div className="h-7 w-16 rounded-control bg-line [animation:cw-pulse_1.2s_ease-in-out_infinite]" />
          </div>))}
      </div>}
      {!busy && below}
      {state.kind === "ready" && children}
    </div>
  );
}

/**
 * One answer card. Pass its index so cards arrive 260ms apart and the text "writes" in. `still` shows it at once,
 * for cards that already arrived before. Keep → Kept pops once, on the click.
 */
export function ArrivingCard({ index, title, sub, kept, onKeep, still }: { index: number; title: string; sub?: string; kept: boolean; onKeep: () => void; still?: boolean }) {
  const [pressed, setPressed] = useState(false);
  const delay = still ? undefined : { animationDelay: `${index * 260}ms` };
  return (
    <div className={`mt-1.5 flex items-center gap-3 rounded-lg border border-line bg-card px-3 py-2.5 max-[560px]:flex-wrap ${still ? "" : "[animation:cw-rise_.4s_var(--ease-brand)_both]"}`} style={delay}>
      <div className={`min-w-0 flex-1 ${still ? "" : "[animation:cw-write_.6s_cubic-bezier(.3,.7,.2,1)_both]"}`} style={delay}>
        <div className="text-[13px] font-medium break-words">{title}</div>{sub && <div className="mt-0.5 text-xs text-text-muted">{sub}</div>}
      </div>
      <button type="button" aria-pressed={kept} onClick={() => { setPressed(true); onKeep(); }}
        className={`flex h-7 items-center gap-1.5 rounded-control border px-2.5 text-xs max-[560px]:w-full max-[560px]:justify-center ${kept ? `border-accent bg-accent text-on-accent ${pressed ? "[animation:cw-pop_.35s_cubic-bezier(.3,1.6,.5,1)]" : ""}` : "border-line-strong hover:bg-hover"}`}>
        <Icon name={kept ? "check" : "plus"} size={14} />{kept ? "Kept" : "Keep"}
      </button>
    </div>
  );
}

/** Answers already shown once in this tab. Saving a Keep reloads the editor; the cards then stay still. */
const shown = new Set<number>();
export function useFirstShow(id: number | undefined, ready: boolean): boolean {
  const [first] = useState(() => ready && id !== undefined && !shown.has(id));
  useEffect(() => { if (ready && id !== undefined) shown.add(id); }, [ready, id]);
  return first;
}
