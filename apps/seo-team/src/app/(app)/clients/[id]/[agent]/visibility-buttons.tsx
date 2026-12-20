"use client";
import { useState } from "react";
import { askTeam, startJob } from "@/app/actions/visibility";
import { Icon } from "@/components/Icon";
import { useAction, useToast } from "@/components/page/Toast";

/** "Check now" / "Suggest questions": a job for the worker. The page updates by itself while it runs. */
export function JobButton({ clientId, kind, label, busy, stuck, progress, failed, primary, compact }: {
  clientId: string; kind: "ai_questions" | "ai_check" | "backlinks"; label: string; busy: boolean; stuck?: boolean;
  /** "3 of 17 questions" while it runs. */ progress?: string | null;
  /** The last try's problem, in plain words. Hidden while a new try runs. */ failed?: string | null; primary?: boolean;
  /** In a card header the notes go in a strip under it instead (FailStrip). */ compact?: boolean;
}) {
  const [pending, run] = useAction();
  const working = pending || busy;
  return (
    <span className="inline-flex flex-col items-center gap-1.5">
      <button type="button" className={`btn ${primary ? "btn-primary" : "btn-secondary"}`} disabled={working} aria-busy={working || undefined}
        onClick={() => run(() => startJob(clientId, kind), "Could not start. Try again.")}>
        {!working && <Icon name={kind === "ai_questions" ? "spark" : "pulse"} size={14} />}{working ? (stuck ? "Waiting for the worker…" : progress ? `Checking ${progress}…` : "Working…") : failed ? "Try again" : label}
      </button>
      {stuck && !compact && <span role="status" className="max-w-[340px] text-center text-xs text-warn">! The worker has not picked this up. Is it running?</span>}
      {!working && failed && !compact && <span role="status" className="max-w-[340px] text-center text-xs text-warn">! {failed}</span>}
    </span>
  );
}

/** "Ask Fixer" / "Ask Penny": one suggestion, approved like any other. */
export function AskButton({ clientId, who, item }: { clientId: string; who: "Fixer" | "Penny"; item: Parameters<typeof askTeam>[1] }) {
  const [pending, run] = useAction();
  const say = useToast();
  const [asked, setAsked] = useState(false);
  return (
    <button type="button" className="btn btn-quiet flex-none" disabled={pending || asked}
      onClick={() => run(async () => { const r = await askTeam(clientId, item); setAsked(true); say(r.message); })}>
      {asked ? "Asked" : `Ask ${who}`}
    </button>
  );
}

/** Under a card header: why the last try stopped, or that the worker is not taking jobs. */
export function FailStrip({ busy, stuck, failed }: { busy: boolean; stuck: boolean; failed: string | null }) {
  const text = stuck ? "The worker has not picked this up. Is it running?" : !busy && failed ? failed : null;
  if (!text) return null;
  return <p role="status" className="border-b border-line px-4 py-2.5 text-[13px] text-warn" style={{ background: "color-mix(in srgb, var(--warn) 8%, transparent)" }}>! {text}</p>;
}
