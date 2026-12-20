"use client";
import { useState } from "react";
import { askPennyForPage } from "@/app/actions/pages";
import { Segmented } from "@/components/controls";
import { Icon } from "@/components/Icon";
import { useAction, useToast } from "@/components/page/Toast";
import { table } from "@/components/ui";
import { cut, type pageChecks, type Tone } from "@/lib/pages";

export type PageView = ReturnType<typeof pageChecks> & { path: string; title: string; description: string; inSitemap: boolean; image: string | null };
type Show = "all" | "work" | "hidden";

const TONE: Record<Tone, string> = { ok: "text-good", warn: "text-warn", bad: "text-bad" };
const shortTone = (v: string): Tone => (v === "Good" ? "ok" : v === "Hidden" ? "bad" : "warn");

/** The Pages list and the open page's detail (design spec 7e). The first page that needs work opens first. */
export function PagesList({ clientId, host, pages }: { clientId: string; host: string; pages: PageView[] }) {
  const [show, setShow] = useState<Show>("all");
  const [open, setOpen] = useState(() => (pages.find((p) => p.state !== "good") ?? pages[0])!.path);
  const shown = pages.filter((p) => show === "all" || p.state === show);
  const page = pages.find((p) => p.path === open) ?? pages[0]!;
  const count = (s: Show) => pages.filter((p) => s === "all" || p.state === s).length;
  // On a phone the detail sits below the list, so opening a page scrolls to it.
  const pick = (path: string) => {
    setOpen(path);
    if (!window.matchMedia("(max-width: 760px)").matches) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => document.getElementById("page-detail")?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }));
  };
  const options = (["all", "work", "hidden"] as const).map((id) => ({ id, label: <>{{ all: "All", work: "Need work", hidden: "Hidden" }[id]} <span className="tabular-nums">{count(id)}</span></> }));

  return (
    <div className="flex flex-wrap items-start gap-5">
      <section className="card min-w-0 flex-[1_1_480px] overflow-hidden">
        <div className="border-b border-line px-4 py-2.5"><Segmented label="Show pages" value={show} options={options} onChange={setShow} /></div>
        {shown.length === 0 ? <p className="px-4 py-4 text-[13px] text-text-muted">No pages here.</p> : (
          <table className={`${table.wrap} table-fixed`}>
            <thead>
              <tr className={table.headRow}>
                <th scope="col" className="text-left">Page</th>
                <th scope="col" className="w-[96px] text-left max-[760px]:w-[88px]">Title</th>
                <th scope="col" className="w-[96px] text-left max-[760px]:hidden">Description</th>
                <th scope="col" className="w-[84px] text-left max-[760px]:hidden">Share</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                const on = p.path === page.path;
                return (
                  <tr key={p.path} className={`${table.row} cursor-pointer ${on ? "bg-selected hover:bg-selected" : ""}`} onClick={() => pick(p.path)}>
                    <td className="min-w-0">
                      <button type="button" aria-pressed={on} onClick={(e) => { e.stopPropagation(); pick(p.path); }} className="block w-full min-w-0 text-left">
                        <span className="block truncate">{p.path}</span>
                        <span className="block truncate text-xs text-text-muted">{p.title || "No title"}</span>
                      </button>
                    </td>
                    <td className={TONE[shortTone(p.short.title)]}>{p.short.title}</td>
                    <td className={`${TONE[shortTone(p.short.description)]} max-[760px]:hidden`}>{p.short.description}</td>
                    <td className={`${TONE[shortTone(p.short.share)]} max-[760px]:hidden`}>{p.short.share}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <Detail key={page.path} clientId={clientId} host={host} page={page} />
    </div>
  );
}

function Detail({ clientId, host, page }: { clientId: string; host: string; page: PageView }) {
  const [pending, run] = useAction();
  const say = useToast();
  const [asked, setAsked] = useState(false);
  const address = `${host}${page.path === "/" ? "" : page.path}`;
  return (
    <aside id="page-detail" aria-label={`${page.path} details`} className="card scroll-mt-4 flex-[0_1_340px] overflow-hidden min-[761px]:sticky min-[761px]:top-[68px] max-[760px]:flex-[1_1_100%]">
      <h2 className="border-b border-line px-4 py-3 text-sm font-semibold [overflow-wrap:anywhere]">{page.path}</h2>
      <div className="flex flex-col gap-4 px-4 py-4">
        <div>
          <div className="mb-1.5 text-xs text-text-muted">On Google</div>
          <div className="rounded-[9px] border border-line px-3 py-2.5">
            <div className="truncate text-xs text-text-soft">{address}</div>
            <div className="mt-0.5 text-[15px] leading-snug text-result-title [overflow-wrap:anywhere]">{page.title ? cut(page.title, 60) : <span className="text-text-muted">No title. Google makes one up.</span>}</div>
            <div className="mt-1 text-[13px] leading-[1.45] text-text-soft [overflow-wrap:anywhere]">{page.description ? cut(page.description, 155) : <span className="text-text-muted">No description. Google picks text from the page.</span>}</div>
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-xs text-text-muted">When shared on Facebook or X</div>
          <div className="overflow-hidden rounded-[9px] border border-line">
            {page.image
              // A plain img: the share image lives on the client's own site or CDN, and Next would proxy it.
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={page.image} alt="" referrerPolicy="no-referrer" loading="lazy" className="block aspect-[1.91/1] w-full bg-selected object-cover" />
              : <div className="grid aspect-[1.91/1] place-items-center bg-selected px-4 text-center text-xs text-text-muted">No share image. A gray box shows instead.</div>}
            <div className="border-t border-line px-3 py-2">
              <div className="truncate text-xs text-text-muted">{host}</div>
              <div className="truncate text-[13px] font-semibold">{page.title || address}</div>
            </div>
          </div>
        </div>
        <dl className="text-[13px]">
          {page.checks.map((c) => (
            <div key={c.label} className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-b-0">
              <dt className="flex-none">{c.label}</dt>
              <dd className={`text-right ${TONE[c.tone]}`}>{c.value}</dd>
            </div>
          ))}
        </dl>
        {page.state !== "good" && (
          <button type="button" className="btn btn-secondary w-full" disabled={pending || asked}
            onClick={() => run(async () => { const r = await askPennyForPage(clientId, page.path); setAsked(true); say(r.message); })}>
            <Icon name="spark" />{asked ? "Asked Penny" : "Ask Penny to fix this page"}
          </button>
        )}
      </div>
    </aside>
  );
}
