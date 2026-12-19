"use client";
import { useOptimistic, useState } from "react";
import { useAction } from "@/components/page/Toast";
import { approveSuggestion, skipSuggestion, undoSuggestion } from "@/app/actions/suggestions";
import { Icon } from "@/components/Icon";
import { Pill } from "@/components/ui";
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
 * Suggestion rows (design spec 4). One coral button per view: Approve on the first open row; the rest are outlined.
 * After Approve: "✓ Preparing a draft" with Undo. After Not now: "Skipped" with Undo.
 */
export function SuggestionList({ rows, show = Infinity, notice }: { rows: SuggestionRow[]; show?: number; notice?: string }) {
  const [all, setAll] = useState(false);
  const [, start] = useAction();
  const [list, set] = useOptimistic(rows, (cur, { id, status }: { id: string; status: SuggestionRow["status"] }) => cur.map((r) => (r.id === id ? { ...r, status } : r)));
  const act = (id: string, status: SuggestionRow["status"], run: (id: string) => Promise<void>) => start(async () => { set({ id, status }); await run(id); });
  const firstOpen = list.find((r) => r.status === "open")?.id;
  const shown = all ? list : list.slice(0, show);
  return (
    <div>
      {notice && <p className="border-b border-line px-4 py-3 text-[13px] text-warn">! {notice}</p>}
      {list.length === 0 && <p className="px-4 py-4 text-[13px] text-good">✓ All clear. Nothing to approve here.</p>}
      {shown.map((s, i) => {
        const p = PRIORITY[s.priority];
        return (
          <article key={s.id} className={`flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 ${i ? "border-t border-line" : ""}`}>
            <div className="min-w-0 flex-[1_1_280px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                <Pill tone={p?.tone ?? "muted"}>{p?.label ?? s.priority}</Pill>
                <span className="inline-flex items-center gap-1.5"><Icon name={s.agent} size={14} />{s.by}</span>
              </div>
              <h3 className="mt-2 text-sm font-semibold break-words">{s.title}</h3>
              <p className="mt-0.5 text-[13px] break-words text-text-soft">{s.why}</p>
              {s.after && (
                <p className="mt-1.5 text-[13px] break-words text-text-muted">Now: <span className="text-text-soft">{s.before ?? "nothing"}</span> → New: <span className="text-text">{s.after}</span></p>
              )}
            </div>
            {s.status === "open" ? (
              <div className="flex gap-2 max-[760px]:w-full max-[760px]:[&>button]:flex-1">
                <button type="button" onClick={() => act(s.id, "skipped", skipSuggestion)} className="btn btn-quiet">Not now</button>
                <button type="button" onClick={() => act(s.id, "approved", approveSuggestion)} className={`btn ${s.id === firstOpen ? "btn-primary" : "btn-secondary"}`}>Approve</button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span role="status" className={`text-[13px] ${s.status === "approved" ? "text-good" : "text-text-muted"}`}>{s.status === "approved" ? "✓ Preparing a draft" : "Skipped"}</span>
                <button type="button" onClick={() => act(s.id, "open", undoSuggestion)} className="btn btn-quiet">Undo</button>
              </div>
            )}
          </article>
        );
      })}
      {list.length > show && (
        <div className="border-t border-line px-4 py-2.5">
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="link">{all ? "Show fewer" : `Show ${list.length - show} more`}</button>
        </div>
      )}
    </div>
  );
}
