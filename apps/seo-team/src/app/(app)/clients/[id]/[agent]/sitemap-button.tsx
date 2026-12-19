"use client";
import { useAction } from "@/components/page/Toast";
import { resubmitSitemap } from "@/app/actions/sitemaps";
import { AutoRefresh } from "@/components/page/AutoRefresh";

export type SitemapView = {
  busy: boolean;
  line: string | null; // what Google says, in words
  tone: "muted" | "green" | "amber";
};

const TONE = { muted: "text-text-muted", green: "text-good", amber: "text-warn" } as const;

/** On Scout's summary. Outlined: the one coral button on a page belongs to the first suggestion. */
export function SitemapButton({ clientId, view }: { clientId: string; view: SitemapView }) {
  const [pending, start] = useAction();
  const busy = pending || view.busy;
  return (
    <div className="flex max-w-[260px] flex-none flex-col items-end gap-1 text-right max-[760px]:max-w-none max-[760px]:basis-full max-[760px]:items-start max-[760px]:pl-10 max-[760px]:text-left">
      <button type="button" disabled={busy} aria-busy={busy} onClick={() => start(() => resubmitSitemap(clientId))}
        className="btn btn-secondary">
        {busy ? "Sending to Google…" : "Resubmit sitemap"}
      </button>
      {view.line && <span role="status" className={`text-xs ${TONE[view.tone]}`}>{view.line}</span>}
      {view.busy && <AutoRefresh />}
    </div>
  );
}
