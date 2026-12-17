"use client";
import { useOptimistic, useState, useTransition } from "react";
import { approveSuggestion, skipSuggestion, undoSuggestion } from "@/app/actions/suggestions";
import { Emoji } from "@/components/controls";
import { PRIORITY } from "@/lib/team";

export type SuggestionRow = {
  id: string;
  priority: string;
  title: string;
  why: string;
  before: string | null;
  after: string | null;
  agent: "scout" | "pulse" | "atlas" | "fixer";
  by: string;
  status: "open" | "approved" | "skipped";
};

/**
 * Suggestion rows. One blue button per page: Approve on the first open row; the rest are grey.
 * After Approve: "✓ Preparing a draft" with Undo. After Not now: "Skipped" with Undo.
 */
export function SuggestionList({ rows, show = Infinity, notice }: { rows: SuggestionRow[]; show?: number; notice?: string }) {
  const [all, setAll] = useState(false);
  const [, start] = useTransition();
  const [list, set] = useOptimistic(rows, (cur, { id, status }: { id: string; status: SuggestionRow["status"] }) => cur.map((r) => (r.id === id ? { ...r, status } : r)));
  const act = (id: string, status: SuggestionRow["status"], run: (id: string) => Promise<void>) => start(async () => { set({ id, status }); await run(id); });
  const firstOpen = list.find((r) => r.status === "open")?.id;
  const shown = all ? list : list.slice(0, show);
  return (
    <>
      <div className="rounded-card bg-card px-5">
        {list.length === 0 && <p className="py-[22px] text-green">✓ All clear. Nothing to approve here.</p>}
        {notice && <p className="border-b border-line py-4 text-amber">{notice}</p>}
        {shown.map((s, i) => (
          <article key={s.id} className={`flex flex-wrap items-center gap-x-6 gap-y-3.5 py-5 ${i ? "border-t border-line" : ""}`}>
            <div className="min-w-0 flex-[1_1_280px]">
              <div className={`text-[0.9375rem] ${PRIORITY[s.priority]?.className ?? "text-text-muted"}`}>{PRIORITY[s.priority]?.label ?? s.priority}</div>
              <h3 className="mt-0.5 mb-1 text-lg leading-[1.3] font-semibold tracking-[-0.01em] break-words">{s.title}</h3>
              <p className="break-words text-text-soft">{s.why}</p>
              {s.after && (
                <p className="mt-2 break-words text-text-muted">Now: {s.before ?? "nothing"}<br /><span className="text-text">New: {s.after}</span></p>
              )}
              <div className="mt-2.5 flex items-center gap-2 text-sm text-text-muted"><Emoji name={s.agent} size={28} />{s.by}</div>
            </div>
            {s.status === "open" ? (
              <div className="flex gap-2 max-[760px]:w-full max-[760px]:[&>button]:flex-1">
                <button type="button" onClick={() => act(s.id, "skipped", skipSuggestion)} className="press min-h-11 rounded-[22px] bg-button-quiet px-[18px] font-medium">Not now</button>
                <button type="button" onClick={() => act(s.id, "approved", approveSuggestion)}
                  className={`press min-h-11 rounded-[22px] px-5 font-semibold text-white ${s.id === firstOpen ? "bg-blue-button" : "bg-button-second"}`}>Approve</button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span role="status" className={s.status === "approved" ? "text-green" : "text-text-muted"}>{s.status === "approved" ? "✓ Preparing a draft" : "Skipped"}</span>
                <button type="button" onClick={() => act(s.id, "open", undoSuggestion)} className="press min-h-11 rounded-[22px] bg-button-quiet px-4 font-medium">Undo</button>
              </div>
            )}
          </article>
        ))}
      </div>
      {list.length > show && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="press mt-3 min-h-11 rounded-[22px] bg-selected px-5 font-medium">
          {all ? "Show fewer" : `Show ${list.length - show} more`}
        </button>
      )}
      <p className="mx-1 mt-2.5 text-sm text-text-muted">Approving only prepares a draft. Nothing goes live until you publish it.</p>
    </>
  );
}
