"use client";
import { useActionState, useState, useTransition } from "react";
import { removeListing, saveListing, type ListingState } from "@/app/actions/local";
import { Select } from "@/components/controls";
import { Dialog } from "@/components/page/Dialog";
import { FIELDS, type Details, type Field } from "@/lib/listings";
import type { ListingRow } from "@/lib/local-seo";

const LABEL: Record<Field, string> = { name: "Name", phone: "Phone", website: "Website", category: "Category", place: "Where", hours: "Hours", shortText: "Short text", description: "Description", logo: "Logo" };
type Kind = "unread" | "says" | "empty" | "not_used";
const kindOf = (v: string | null | undefined): Kind => (v === undefined ? "unread" : v === null ? "not_used" : v === "" ? "empty" : "says");

/**
 * Type what one site says. Sites are never scraped: someone opens the site and reads it. A field left on
 * "Not read yet" never counts as a match.
 */
export function ListingSheet({ listing, details, onClose }: { listing: ListingRow; details: Details | null; onClose: () => void }) {
  const [kinds, setKinds] = useState<Record<Field, Kind>>(() => Object.fromEntries(FIELDS.map((f) => [f, kindOf(listing.says[f])])) as Record<Field, Kind>);
  const [values, setValues] = useState<Record<Field, string>>(() => Object.fromEntries(FIELDS.map((f) => [f, listing.says[f] ?? ""])) as Record<Field, string>);
  const [status, setStatus] = useState(listing.status);
  const [state, action, pending] = useActionState<ListingState, FormData>(async (s, f) => {
    const r = await saveListing(s, f);
    if (r.saved) onClose();
    return r;
  }, { error: null, saved: false });
  const [removing, startRemove] = useTransition();
  const [sure, setSure] = useState(false);
  const field = "min-h-11 w-full rounded-field border border-field-line bg-well px-3";

  return (
    <Dialog label={`${listing.site}: what it says`} onClose={onClose}
      className="absolute inset-x-4 top-10 bottom-10 mx-auto flex max-w-[720px] flex-col overflow-clip rounded-sheet bg-card shadow-[0_30px_80px_rgba(0,0,0,0.55)] max-[760px]:inset-0 max-[760px]:rounded-none">
      <form action={action} className="flex min-h-0 flex-auto flex-col">
        <input type="hidden" name="id" value={listing.id} />
        <header className="flex-none px-6 pt-[22px] pb-4 max-[760px]:px-4">
          <h2 className="text-[1.625rem] leading-[1.2] font-bold tracking-[-0.018em]">{listing.site}</h2>
          <p className="mt-1 text-text-muted">Open the site, read the listing and type what it says. {details ? "" : "Save your business details first to compare."}</p>
        </header>
        <div className="min-h-0 flex-auto overflow-y-auto border-t border-line px-6 py-4 max-[760px]:px-4">
          <div className="grid grid-cols-2 gap-3 max-[560px]:grid-cols-1">
            <label className="block">
              <span className="text-sm text-text-muted">Status</span>
              <Select name="status" value={status} onChange={(e) => setStatus(e.target.value as ListingRow["status"])}>
                <option value="todo">Not listed yet</option>
                <option value="sent">Sent, waiting for them</option>
                <option value="live">Live</option>
              </Select>
            </label>
            <label className="block">
              <span className="text-sm text-text-muted">Listing address</span>
              <input name="url" type="url" defaultValue={listing.url ?? ""} placeholder="https://" className={field} />
            </label>
          </div>
          {status === "live" && (
            <div className="mt-4">
              {FIELDS.map((f) => (
                <div key={f} className="grid grid-cols-[120px_170px_minmax(0,1fr)] items-start gap-2.5 border-t border-line py-3 max-[560px]:grid-cols-[minmax(0,1fr)_170px]">
                  <div className="pt-2.5 font-semibold">{LABEL[f]}{details && f !== "logo" && <span className="block text-sm font-normal break-words text-text-muted">Yours: {details[f] || "not set"}</span>}</div>
                  <Select name={`${f}-kind`} value={kinds[f]} aria-label={`${LABEL[f]} on ${listing.site}`} onChange={(e) => setKinds({ ...kinds, [f]: e.target.value as Kind })}>
                    <option value="unread">Not read yet</option>
                    <option value="says">It says…</option>
                    <option value="empty">Left empty</option>
                    <option value="not_used">Not used here</option>
                  </Select>
                  {kinds[f] === "says" && (f === "description" || f === "shortText"
                    ? <textarea name={f} value={values[f]} onChange={(e) => setValues({ ...values, [f]: e.target.value })} rows={3} maxLength={750} aria-label={`What ${listing.site} says: ${LABEL[f]}`} className={`${field} col-span-full block resize-y py-2.5 min-[561px]:col-start-3`} />
                    : <input name={f} value={values[f]} onChange={(e) => setValues({ ...values, [f]: e.target.value })} maxLength={750} aria-label={`What ${listing.site} says: ${LABEL[f]}`} className={`${field} max-[560px]:col-span-full`} />)}
                </div>
              ))}
            </div>
          )}
        </div>
        <footer className="flex flex-none flex-wrap items-center gap-2 border-t border-line px-6 py-4 max-[760px]:px-4">
          <button disabled={pending} className="press min-h-11 rounded-[22px] bg-blue-button px-5 font-semibold text-white">{pending ? "Saving…" : "Save"}</button>
          <button type="button" onClick={onClose} className="press min-h-11 rounded-[22px] bg-button-quiet px-5 font-medium">Cancel</button>
          {state.error && <span role="alert" className="text-amber">! {state.error}</span>}
          <span className="flex-1" />
          {sure
            ? <button type="button" disabled={removing} onClick={() => startRemove(async () => { await removeListing(listing.id); onClose(); })} className="press min-h-11 rounded-[22px] bg-button-second px-4 font-semibold text-red">Yes, remove {listing.site}</button>
            : <button type="button" onClick={() => setSure(true)} className="press min-h-11 rounded-[22px] bg-button-quiet px-4 font-medium">Remove…</button>}
        </footer>
      </form>
    </Dialog>
  );
}
