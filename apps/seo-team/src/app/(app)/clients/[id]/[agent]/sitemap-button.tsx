"use client";
import { useTransition } from "react";
import { resubmitSitemap } from "@/app/actions/sitemaps";
import { AutoRefresh } from "@/components/page/AutoRefresh";

export type SitemapView = {
  busy: boolean;
  line: string | null; // what Google says, in words
  tone: "muted" | "green" | "amber";
};

const TONE = { muted: "text-text-muted", green: "text-green", amber: "text-amber" } as const;

/** Scout's header button. Grey: the one blue button on a page belongs to the first suggestion. */
export function SitemapButton({ clientId, view }: { clientId: string; view: SitemapView }) {
  const [pending, start] = useTransition();
  const busy = pending || view.busy;
  return (
    <div className="flex max-w-[300px] flex-col items-end gap-1.5 text-right max-[760px]:items-start max-[760px]:text-left">
      <button type="button" disabled={busy} onClick={() => start(() => resubmitSitemap(clientId))}
        className="press flex min-h-11 items-center gap-2 rounded-[22px] bg-selected px-5 font-medium disabled:opacity-70">
        {busy ? "Sending to Google…" : "Resubmit sitemap"}
      </button>
      {view.line && <span role="status" className={`text-sm ${TONE[view.tone]}`}>{view.line}</span>}
      {view.busy && <AutoRefresh />}
    </div>
  );
}
