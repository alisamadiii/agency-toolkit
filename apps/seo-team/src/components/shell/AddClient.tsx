"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { addClient, lookForSites, type AddState } from "@/app/actions/clients";
import { Select } from "@/components/controls";
import { addNote, propertyLabel, type Found } from "@/lib/sites";

export type AddClientProps = { found: Found[]; lookedAt: string | null; fresh: boolean };

const NOTE = { green: "text-green", amber: "text-amber", grey: "text-text-muted" } as const;

/** The rail button and its sheet: lists websites in the Google account that are not clients yet. */
export function AddClient(props: AddClientProps) {
  const [open, setOpen] = useState<{ lookedAt: string | null; looking: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(null); requestAnimationFrame(() => button.current?.focus()); };
  const show = () => {
    // A list older than 10 minutes: ask the worker to read the Google account again.
    if (!props.fresh) lookForSites();
    setOpen({ lookedAt: props.lookedAt, looking: !props.fresh });
  };
  return (
    <>
      <button ref={button} type="button" onClick={show} aria-haspopup="dialog"
        className="press flex w-20 flex-none flex-col items-center gap-1.5 rounded-rail-item py-2 text-[0.8125rem] leading-[1.2] font-medium text-text-muted">
        <svg viewBox="0 0 46 46" width={46} height={46} aria-hidden className="flex-none">
          <rect x="1" y="1" width="44" height="44" rx="11" fill="none" stroke="var(--color-field-line)" strokeWidth="1.5" strokeDasharray="4 3" />
          <path d="M23 14v18M14 23h18" stroke="var(--color-text)" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        Add client
      </button>
      {open && createPortal(<Sheet found={props.found} looking={open.looking && props.lookedAt === open.lookedAt} onClose={close} />, document.body)}
    </>
  );
}

type Choice = { domain: string; gsc: string; ga: string };
const first = (f: Found): Choice => ({ domain: f.domain, gsc: f.gsc[0]?.id ?? "", ga: f.ga[0]?.id ?? "" });

function Sheet({ found, looking, onClose }: { found: Found[]; looking: boolean; onClose: () => void }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const site = found.find((f) => f.domain === choice?.domain) ?? found[0];
  const { gsc, ga } = choice?.domain === site?.domain ? choice : site ? first(site) : { gsc: "", ga: "" };
  const [state, action, pending] = useActionState<AddState, FormData>(addClient, { error: null });

  useEffect(() => { box.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, button")?.focus(); }, []);
  // While the worker reads the Google account, refresh the list every 3 seconds, for a minute at most.
  useEffect(() => {
    if (!looking) return;
    let n = 0;
    const t = setInterval(() => { router.refresh(); if (++n >= 20) clearInterval(t); }, 3000);
    return () => clearInterval(t);
  }, [looking, router]);

  const set = (patch: Partial<Choice>) => site && setChoice({ domain: site.domain, gsc, ga, ...patch });
  const note = site ? addNote(gsc || null, ga || null) : looking ? { text: "Looking for websites in your Google account.", tone: "grey" as const } : { text: "Every website in your Google account is already added.", tone: "grey" as const };
  const ready = !!site && (!!gsc || !!ga);
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); }
    if (e.key !== "Tab" || !box.current) return;
    const all = [...box.current.querySelectorAll<HTMLElement>("input:not([type=hidden]):not([disabled]), select, button:not([disabled])")];
    const first = all[0], last = all.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };

  return (
    <div className="fixed inset-0 z-10 overflow-y-auto bg-black/60 px-4 pt-[72px] pb-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="add-title" onKeyDown={keys}
        className="animate-rise mx-auto max-w-[560px] rounded-sheet bg-card px-6 pt-[26px] pb-6 shadow-[0_30px_80px_rgba(0,0,0,0.55)]">
        <h2 id="add-title" className="text-[1.625rem] leading-[1.2] font-bold tracking-[-0.018em]">Add a client</h2>
        <p className="mt-1.5 mb-[18px] text-text-muted">These websites are in your Google account and not in your dashboard yet.</p>
        <form action={action}>
          <input type="hidden" name="domain" value={site?.domain ?? ""} />
          <input type="hidden" name="name" value={site?.name ?? ""} />
          {found.length > 0 && (
            <div role="radiogroup" aria-label="Website" className="-mx-2 flex max-h-[min(340px,40dvh)] flex-col gap-1 overflow-y-auto">
              {found.map((f) => (
                <label key={f.domain} className={`relative flex min-h-[60px] cursor-pointer items-center gap-3.5 rounded-tile px-3 py-2 ${f.domain === site?.domain ? "bg-selected" : ""}`}>
                  <span className="min-w-0 flex-1 leading-[1.3]">
                    <span className="block font-semibold">{f.name}</span>
                    <span className="block text-[0.9375rem] [overflow-wrap:anywhere] text-text-muted">{f.domain}</span>
                  </span>
                  <input type="radio" name="site" checked={f.domain === site?.domain} onChange={() => setChoice(first(f))} className="m-0 size-[22px] flex-none accent-blue" />
                </label>
              ))}
            </div>
          )}
          {site && (
            <div className="mt-[18px] grid gap-3.5">
              <label className="block">
                <span className="mb-1.5 block text-[0.9375rem] text-text-soft">Google Search Console</span>
                <Select name="gsc" value={gsc} onChange={(e) => set({ gsc: e.target.value })}>
                  {site.gsc.map((s) => <option key={s.id} value={s.id}>{propertyLabel(s.id)}</option>)}
                  <option value="">Not connected</option>
                </Select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[0.9375rem] text-text-soft">Google Analytics</span>
                <Select name="ga" value={ga} onChange={(e) => set({ ga: e.target.value })}>
                  {site.ga.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  <option value="">Not connected</option>
                </Select>
              </label>
            </div>
          )}
          {note && <p className={`mt-3 text-[0.9375rem] ${NOTE[note.tone]}`}>{note.text}</p>}
          {state.error && <p role="alert" className="mt-2 text-[0.9375rem] text-amber">! {state.error}</p>}
          <div className="mt-[22px] flex justify-end gap-2.5">
            <button type="button" onClick={onClose} className="press min-h-[46px] rounded-[23px] bg-button-quiet px-5 font-medium">Cancel</button>
            <button type="submit" disabled={pending} aria-disabled={!ready} onClick={(e) => !ready && e.preventDefault()}
              className="press min-h-[46px] rounded-[23px] bg-blue-button px-5 font-semibold text-white aria-disabled:opacity-60">Add client</button>
          </div>
        </form>
      </div>
    </div>
  );
}
