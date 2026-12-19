"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { addClient, lookForSites, type AddState } from "@/app/actions/clients";
import { addNote, defaultChoice, propertyOptions, type Found, type GoogleSite } from "@/lib/sites";
import { Icon } from "@/components/Icon";
import { PropertySelect, propertyWarning } from "./PropertySelect";

export type AddClientProps = { found: Found[]; sites: GoogleSite[]; lookedAt: string | null; fresh: boolean };

const NOTE = { green: "text-good", amber: "text-warn", grey: "text-text-muted" } as const;

/** "+ Add client" (in the sidebar, or a button on a card) and its sheet: websites in the Google account that are not clients yet. */
export function AddClient({ variant = "sidebar", ...props }: AddClientProps & { variant?: "sidebar" | "button" }) {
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
        className={variant === "button" ? "btn btn-secondary" : "press flex h-8 flex-none items-center gap-[9px] rounded-control px-2.5 text-[13.5px] font-medium text-text-muted hover:bg-hover hover:text-text"}>
        <Icon name="plus" />Add client
      </button>
      {open && createPortal(<Sheet found={props.found} sites={props.sites} looking={open.looking && props.lookedAt === open.lookedAt} onClose={close} />, document.body)}
    </>
  );
}

type Form = { domain: string; name: string; website: string; gsc: string; ga: string };

/** Picking a website fills the form; every field can still be changed. Properties are only pre-picked on an exact match. */
const fromFound = (f: Found, sites: GoogleSite[]): Form => ({
  domain: f.domain, name: f.name, website: f.domain,
  gsc: defaultChoice(propertyOptions("gsc", f.domain, sites)),
  ga: defaultChoice(propertyOptions("ga", f.domain, sites)),
});

function Sheet({ found, sites, looking, onClose }: { found: Found[]; sites: GoogleSite[]; looking: boolean; onClose: () => void }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<Form | null>(null);
  const current = form ?? (found[0] ? fromFound(found[0], sites) : { domain: "", name: "", website: "", gsc: "", ga: "" });
  const set = (patch: Partial<Form>) => setForm({ ...current, ...patch });
  const [state, action, pending] = useActionState<AddState, FormData>(addClient, { error: null });
  const gscGroups = propertyOptions("gsc", current.website, sites);
  const gaGroups = propertyOptions("ga", current.website, sites);

  useEffect(() => { box.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, button")?.focus(); }, []);
  // While the worker reads the Google account, refresh the list every 3 seconds, for a minute at most.
  useEffect(() => {
    if (!looking) return;
    let n = 0;
    const t = setInterval(() => { router.refresh(); if (++n >= 20) clearInterval(t); }, 3000);
    return () => clearInterval(t);
  }, [looking, router]);

  const note = !current.website && !found.length
    ? looking ? { text: "Looking for websites in your Google account.", tone: "grey" as const } : { text: "Every website in your Google account is already added. You can still type one.", tone: "grey" as const }
    : addNote(current.gsc || null, current.ga || null);
  const warnings = [propertyWarning("gsc", current.gsc, gscGroups), propertyWarning("ga", current.ga, gaGroups)].filter(Boolean);
  const ready = !!current.website && (!!current.gsc || !!current.ga);
  const field = "field h-8 w-full px-2.5 max-[760px]:h-9";

  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); }
    if (e.key !== "Tab" || !box.current) return;
    const all = [...box.current.querySelectorAll<HTMLElement>("input:not([type=hidden]):not([disabled]), select, button:not([disabled])")];
    const first = all[0], last = all.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };

  return (
    <div className="fixed inset-0 z-10 overflow-y-auto bg-black/45 px-4 pt-[72px] pb-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="add-title" onKeyDown={keys}
        className="animate-rise mx-auto max-w-[520px] rounded-sheet border border-line bg-card px-5 pt-5 pb-5 shadow-card">
        <h2 id="add-title" className="text-base font-semibold">Add a client</h2>
        <p className="mt-1 mb-4 text-[13px] text-text-muted">These websites are in your Google account and not in your dashboard yet.</p>
        <form action={action}>

          {found.length > 0 && (
            <div role="radiogroup" aria-label="Website" className="-mx-2 flex max-h-[min(340px,40dvh)] flex-col gap-1 overflow-y-auto">
              {found.map((f) => (
                <label key={f.domain} className={`relative mx-2 flex min-h-[52px] cursor-pointer items-center gap-3 rounded-control border px-3 py-2 ${f.domain === current.domain ? "border-accent bg-accent-soft" : "border-line hover:bg-hover"}`}>
                  <span className="min-w-0 flex-1 leading-[1.3]">
                    <span className="block text-[13.5px] font-medium">{f.name}</span>
                    <span className="block text-xs [overflow-wrap:anywhere] text-text-muted">{f.domain}</span>
                  </span>
                  <input type="radio" name="site" checked={f.domain === current.domain} onChange={() => setForm(fromFound(f, sites))} className="m-0 size-4 flex-none accent-[var(--accent)]" />
                </label>
              ))}
            </div>
          )}
          <div className="mt-[18px] grid gap-3.5">
            <div className="grid grid-cols-2 gap-3 max-[560px]:grid-cols-1">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-text-soft">Name</span>
                <input name="name" value={current.name} onChange={(e) => set({ name: e.target.value })} className={field} required />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-text-soft">Website</span>
                <input name="website" value={current.website} onChange={(e) => set({ website: e.target.value })} placeholder="example.com" className={field} required />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 max-[560px]:grid-cols-1">
            <label className="block" htmlFor="add-gsc">
              <span className="mb-1 block text-xs font-medium text-text-soft">Google Search Console</span>
              <PropertySelect id="add-gsc" name="gsc" value={current.gsc} groups={gscGroups} onChange={(v) => set({ gsc: v })} />
            </label>
            <label className="block" htmlFor="add-ga">
              <span className="mb-1 block text-xs font-medium text-text-soft">Google Analytics</span>
              <PropertySelect id="add-ga" name="ga" value={current.ga} groups={gaGroups} onChange={(v) => set({ ga: v })} />
            </label>
            </div>
          </div>
          {note && <p className={`mt-3 text-[13px] ${NOTE[note.tone]}`}>{note.text}</p>}
          {warnings.map((w) => <p key={w} className="mt-1 text-[13px] text-warn">{w}</p>)}
          {state.error && <p role="alert" className="mt-2 text-[13px] text-warn">! {state.error}</p>}
          <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={onClose} className="btn btn-quiet">Cancel</button>
            <button type="submit" disabled={pending} aria-busy={pending} aria-disabled={!ready} onClick={(e) => !ready && e.preventDefault()}
              className="btn btn-primary aria-disabled:opacity-60">Add client</button>
          </div>
        </form>
      </div>
    </div>
  );
}
