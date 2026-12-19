"use client";
import { useState } from "react";
import { useAction } from "@/components/page/Toast";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { askForChange, discardDraft, markDone, publishDraft, undoDiscard, undoDone } from "@/app/actions/drafts";
import { Icon } from "@/components/Icon";
import { resultPath } from "@/lib/team";

export type Draft = {
  id: string; client: string; hasRepo: boolean; madeBy: string; kind: string; title: string; note: string | null; pageUrl: string | null;
  oldTitle: string | null; oldText: string | null; newTitle: string | null; newText: string | null; bodyMarkdown: string | null;
  status: string; error: string | null; pullRequestUrl: string | null;
};

const AGENT = { penny: "Penny", fixer: "Fixer" } as Record<string, string>;

/** One draft: what changes, and the buttons. Text from Claude is shown as text; Markdown never becomes raw HTML. */
export function DraftView({ draft: d }: { draft: Draft }) {
  const [pending, start] = useAction();
  const [asking, setAsking] = useState(false);
  const [change, setChange] = useState("");
  const [copied, setCopied] = useState(false);
  const run = (act: () => Promise<void>) => start(act);
  const post = d.kind === "blog_post" || d.kind === "page";

  const copy = async () => {
    const text = post
      ? `${d.title}\n\n${d.bodyMarkdown ?? ""}`
      : [d.pageUrl && `Page: ${d.pageUrl}`, d.newTitle && `Title: ${d.newTitle}`, d.newText && `Description: ${d.newText}`].filter(Boolean).join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };

  return (
    <section className="card min-w-0 flex-[1_1_min(520px,100%)] px-5 pt-4 pb-5 max-[760px]:px-4">
      <div className="flex items-center gap-1.5 text-xs text-text-muted"><Icon name={d.madeBy === "fixer" ? "fixer" : "penny"} size={14} />{d.client}. Written by {AGENT[d.madeBy] ?? d.madeBy}</div>
      <h2 className="mt-1.5 mb-4 text-lg font-semibold break-words">{d.title}</h2>

      {!post && (d.newTitle || d.newText) && (
        <>
          <div className="grid grid-cols-2 gap-3 max-[900px]:grid-cols-1">
            <div className="rounded-card border border-line px-4 py-3.5">
              <div className="text-xs font-medium text-text-muted">On Google now</div>
              {d.pageUrl && <div className="mt-2 text-xs [overflow-wrap:anywhere] text-text-soft">{resultPath(d.pageUrl)}</div>}
              <div className="my-0.5 text-[17px] break-words text-result-title">{d.oldTitle ?? "No title"}</div>
              <div className="text-[13px] break-words text-text-muted">{d.oldText ?? "No description"}</div>
            </div>
            <div className="rounded-card border border-accent px-4 py-3.5 shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)]">
              <div className="text-xs font-medium text-accent-text">After you publish</div>
              {d.pageUrl && <div className="mt-2 text-xs [overflow-wrap:anywhere] text-text-soft">{resultPath(d.pageUrl)}</div>}
              <div className="my-0.5 text-[17px] break-words text-result-title">{d.newTitle ?? d.oldTitle}</div>
              <div className="text-[13px] break-words text-text-soft">{d.newText ?? d.oldText}</div>
            </div>
          </div>
          {d.note && <p className="mt-3 text-[13px] text-text-soft">{d.note}</p>}
        </>
      )}

      {post && (
        <>
          <div className="max-w-[640px] text-[14px] leading-[1.65] text-text-soft">
            <Markdown remarkPlugins={[remarkGfm]} skipHtml components={MD}>{d.bodyMarkdown ?? ""}</Markdown>
          </div>
          {d.note && <p className="mt-3 rounded-control px-3 py-2.5 text-[13px] text-warn" style={{ background: "color-mix(in srgb, var(--warn) 10%, transparent)" }}>! {d.note}</p>}
        </>
      )}

      {d.status === "ready" && (
        <>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4 max-[760px]:[&>button]:flex-1">
            {d.hasRepo
              ? <button type="button" disabled={pending} onClick={() => run(() => publishDraft(d.id))} className="btn btn-primary">Publish to website</button>
              : copied
                ? <button type="button" disabled={pending} onClick={() => run(() => markDone(d.id))} className="btn btn-primary">Mark as done</button>
                : <button type="button" onClick={copy} className="btn btn-primary">Copy the change</button>}
            <button type="button" onClick={() => setAsking(!asking)} aria-expanded={asking} className="btn btn-secondary">Ask for a change</button>
            <button type="button" disabled={pending} onClick={() => run(() => discardDraft(d.id))} className="btn btn-quiet">Discard</button>
          </div>
          {copied && !d.hasRepo && <p role="status" className="mt-3 text-[13px] text-good">✓ Copied. Make the change on the website, then press Mark as done.</p>}
          {asking && (
            <div className="mt-4">
              <label htmlFor="change" className="mb-1 block text-xs font-medium text-text-soft">What should change?</label>
              <textarea id="change" rows={3} value={change} onChange={(e) => setChange(e.target.value)} placeholder="Make it shorter and mention free parking"
                className="field w-full resize-y px-2.5 py-2" />
              <button type="button" disabled={pending || !change.trim()} onClick={() => run(() => askForChange(d.id, change))} className="btn btn-secondary mt-2">Send</button>
            </div>
          )}
        </>
      )}

      {d.status !== "ready" && (
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <span role="status" className={`text-[13px] font-medium ${STATE[d.status]?.className ?? "text-text-muted"}`}>
            {d.status === "failed" ? `! Publishing failed: ${d.error ?? "no reason given"}` : STATE[d.status]?.text ?? d.status}
          </span>
          {d.status === "discarded" && <button type="button" onClick={() => run(() => undoDiscard(d.id))} className="btn btn-secondary">Undo</button>}
          {d.status === "published" && !d.pullRequestUrl && <button type="button" onClick={() => run(() => undoDone(d.id))} className="btn btn-secondary">Undo</button>}
          {d.status === "failed" && d.hasRepo && <button type="button" onClick={() => run(() => publishDraft(d.id))} className="btn btn-secondary">Try again</button>}
        </div>
      )}
    </section>
  );
}

const STATE: Record<string, { text: string; className: string }> = {
  writing: { text: "Penny is writing this draft", className: "text-text-muted" },
  changing: { text: "Being changed", className: "text-text-muted" },
  publishing: { text: "Publishing", className: "text-text-muted" },
  published: { text: "✓ Published to the website", className: "text-good" },
  discarded: { text: "Discarded", className: "text-text-muted" },
  failed: { text: "", className: "text-bad" },
};

/** Blog post styles from the prototype. A paragraph that reads "[photo: …]" becomes the slot for a real photo. */
const MD: React.ComponentProps<typeof Markdown>["components"] = {
  p: ({ children }) => {
    const text = typeof children === "string" ? children : Array.isArray(children) && children.every((c) => typeof c === "string") ? children.join("") : null;
    const photo = text?.match(/^\[photo:\s*(.+)\]$/i);
    if (photo) return <span className="my-4 grid aspect-video w-full place-items-center rounded-card border border-dashed border-line-strong text-center text-[13px] text-text-muted">{photo[1]}</span>;
    return <p className="mb-4">{children}</p>;
  },
  h1: ({ children }) => <h3 className="mt-5 mb-2 text-base font-semibold text-text first:mt-0">{children}</h3>,
  h2: ({ children }) => <h3 className="mt-5 mb-2 text-base font-semibold text-text first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mt-4 mb-2 text-sm font-semibold text-text">{children}</h4>,
  ul: ({ children }) => <ul className="mb-4 list-disc pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-4 list-decimal pl-5">{children}</ol>,
  a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer nofollow" className="text-accent-text underline">{children}</a>,
  img: ({ alt }) => <span className="my-4 grid aspect-video w-full place-items-center rounded-card border border-dashed border-line-strong text-[13px] text-text-muted">{alt || "Photo"}</span>,
  table: ({ children }) => <table className="mb-4 w-full max-w-[440px] border-separate border-spacing-0 text-[13px] [&_tbody_tr:last-child>*]:border-b-0">{children}</table>,
  th: ({ children, style }) => <th style={style} className="border-b border-line py-2 font-normal text-text-muted [&:not([style])]:text-left">{children}</th>,
  td: ({ children, style }) => <td style={style} className="border-b border-line py-2.5 first:font-medium first:text-text">{children}</td>,
};
