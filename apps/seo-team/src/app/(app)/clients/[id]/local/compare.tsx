"use client";
import { useState, useTransition } from "react";
import { markFixed, markSent } from "@/app/actions/local";
import { Switch } from "@/components/controls";
import { Dialog } from "@/components/page/Dialog";
import { cellState, FIELDS, score, wordDiff, type CellState, type Details, type Field, type Says } from "@/lib/listings";
import type { ListingRow, ProfileSnapshot } from "@/lib/local-seo";
import { monthDay, useCopy } from "./shared";

export type Pick = { site: string; field: Field };
type Col = { id: string | null; name: string; status: "todo" | "sent" | "live"; says: Says; url: string | null; sentOn: string | null };
type Cell = CellState | "waiting" | "not_listed";

const LABEL: Record<Field, string> = { name: "Name", phone: "Phone", website: "Website", category: "Category", place: "Where", hours: "Hours", shortText: "Short text", description: "Description", logo: "Logo" };
const WORD: Record<Cell, [string, string]> = {
  same: ["✓ Same", "text-green"], different: ["! Different", "text-amber"], old: ["✕ Old", "text-red"], missing: ["! Missing", "text-amber"],
  not_used: ["Not used here", "text-text-muted"], unknown: ["Not read yet", "text-text-muted"], waiting: ["Waiting", "text-text-muted"], not_listed: ["Not listed", "text-text-muted"],
};
const OFF: Cell[] = ["old", "different", "missing"];
const WORST: Cell[] = ["old", "different", "missing"];

/** What Google's own profile says, as one more column. The logo is not read, so it stays "Not read yet". */
function googleSays(p: ProfileSnapshot): Says {
  return {
    name: p.title ?? undefined, phone: p.phone ?? "", website: p.websiteUri ?? "", category: p.primaryCategory ?? "",
    place: p.address ?? p.serviceArea?.join(", ") ?? "", hours: p.hours ?? "", shortText: null, description: p.description ?? "",
  };
}

export function CompareSheet({ clientName, details, listings, profile, profileUrl, pick, onClose }: {
  clientName: string; details: Details; listings: ListingRow[]; profile: ProfileSnapshot | null; profileUrl: string; pick: Pick | null; onClose: () => void;
}) {
  const cols: Col[] = [
    ...(profile ? [{ id: null, name: "Google", status: "live" as const, says: googleSays(profile), url: profileUrl, sentOn: null }] : []),
    ...listings.map((l) => ({ id: l.id, name: l.site, status: l.status, says: l.says, url: l.url, sentOn: l.sentOn })),
  ];
  const cell = (c: Col, f: Field): Cell => (c.status === "todo" ? "not_listed" : c.status === "sent" ? "waiting" : cellState(f, details, c.says));
  // It opens on the most serious cell.
  const worst = (): Pick | null => {
    for (const w of WORST) for (const f of FIELDS) for (const c of cols) if (cell(c, f) === w) return { site: c.name, field: f };
    return cols[0] ? { site: cols[0].name, field: "name" } : null;
  };
  const [sel, setSel] = useState<Pick | null>(pick ?? worst());
  const [only, setOnly] = useState(false);
  const [pending, start] = useTransition();
  const { copy, label } = useCopy();
  const total = cols.reduce((n, c) => n + FIELDS.filter((f) => OFF.includes(cell(c, f))).length, 0);
  const rows = FIELDS.filter((f) => !only || cols.some((c) => OFF.includes(cell(c, f))));
  const head = (c: Col): [string, string] => {
    if (c.status === "todo") return ["Not listed yet", "text-text-muted"];
    if (c.status === "sent") return ["Waiting for them", "text-text-muted"];
    const s = score(details, c.says);
    if (!s.of) return ["Not read yet", "text-text-muted"];
    return [`${s.same === s.of ? "✓ " : ""}${s.same} of ${s.of} match`, s.old ? "text-red" : s.same < s.of ? "text-amber" : "text-green"];
  };
  const rank = (c: Col) => ["text-red", "text-amber", "text-green", "text-text-muted"].indexOf(head(c)[1]);
  const chosen = sel ? cols.find((c) => c.name === sel.site) : undefined;

  return (
    <Dialog label="Compare listings" onClose={onClose}
      className="absolute inset-x-[50px] inset-y-10 mx-auto flex max-w-[1340px] flex-col overflow-clip rounded-sheet bg-card shadow-[0_30px_80px_rgba(0,0,0,0.55)] max-[760px]:inset-0 max-[760px]:rounded-none">
      <header className="flex flex-none flex-wrap items-center gap-x-5 gap-y-3 px-6 pt-[22px] pb-4 max-[760px]:px-4">
        <div className="min-w-0 flex-[1_1_260px]">
          <h2 className="text-[1.625rem] leading-[1.2] font-bold tracking-[-0.018em]">Compare listings</h2>
          <p className={`mt-1 ${total ? "text-amber" : "text-green"}`}>{total ? `${total} ${total === 1 ? "thing" : "things"} to fix for ${clientName}` : `✓ Everything matches for ${clientName}`}</p>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">Only show differences<Switch checked={only} onChange={(e) => setOnly(e.target.checked)} /></label>
        <button type="button" onClick={onClose} className="press min-h-11 rounded-[22px] bg-button-quiet px-5 font-medium">Done</button>
      </header>

      {/* Desktop: "Detail" and "Your details" stay put while the sites scroll sideways. */}
      <div className="min-h-0 flex-auto overflow-auto border-t border-line max-[760px]:hidden">
        {rows.length === 0 ? <p className="px-6 py-9 text-green">✓ Everything matches.</p> : (
          <table className="border-separate border-spacing-0 text-left">
            <thead>
              <tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-[2] [&>th]:border-b [&>th]:border-line [&>th]:bg-card [&>th]:px-3 [&>th]:pt-3.5 [&>th]:pb-3 [&>th]:align-top">
                <th scope="col" className="left-0 z-[3]! w-[148px] min-w-[148px] pl-6! font-normal text-text-muted">Detail</th>
                <th scope="col" className="left-[148px] z-[3]! w-[238px] min-w-[238px] bg-selected/40! font-bold">Your details<span className="block text-sm font-normal text-text-muted">What every site should say</span></th>
                {cols.map((c) => { const [t, cls] = head(c); return <th key={c.name} scope="col" className="min-w-[155px] font-bold">{c.name}<span className={`block text-sm font-normal ${cls}`}>{t}</span></th>; })}
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f} className="[&>*]:border-b [&>*]:border-line [&>*]:px-3 [&>*]:py-2 [&>*]:align-top">
                  <th scope="row" className="sticky left-0 z-[1] bg-card py-4! pl-6! font-semibold">{LABEL[f]}</th>
                  <td className="sticky left-[148px] z-[1] bg-[#323234] py-4! break-words">{f === "logo" ? "Current logo" : details[f] || <span className="text-text-muted">Not set</span>}</td>
                  {cols.map((c) => {
                    const st = cell(c, f), [w, cls] = WORD[st], on = sel?.site === c.name && sel.field === f;
                    const v = st === "old" || st === "different" ? c.says[f] : null;
                    return (
                      <td key={c.name}>
                        <button type="button" onClick={() => setSel({ site: c.name, field: f })} aria-pressed={on} aria-label={`${c.name}, ${LABEL[f]}: ${w}`}
                          className={`press -mx-1.5 block min-h-11 w-[calc(100%+12px)] rounded-row px-1.5 py-1.5 text-left ${on ? "bg-selected-strong" : ""}`}>
                          <span className={`block font-semibold ${cls} ${st === "not_used" || st === "unknown" || st === "waiting" || st === "not_listed" ? "font-medium!" : ""}`}>{w}</span>
                          {v && <span className="line-clamp-2 block break-words text-text-soft">{v}</span>}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Phone: sites are buttons in a row, worst first, and each detail opens in place. */}
      <div className="hidden min-h-0 flex-auto flex-col max-[760px]:flex">
        <div role="group" aria-label="Site" className="no-scrollbar flex flex-none gap-1.5 overflow-x-auto px-4 pb-3.5">
          {[...cols].sort((a, b) => rank(a) - rank(b)).map((c) => {
            const [t, cls] = head(c), on = chosen?.name === c.name;
            return (
              <button key={c.name} type="button" aria-pressed={on} onClick={() => setSel({ site: c.name, field: FIELDS.find((f) => OFF.includes(cell(c, f))) ?? "name" })}
                className={`press min-h-[52px] flex-none rounded-well px-4 py-1.5 text-left leading-tight whitespace-nowrap ${on ? "bg-selected-strong" : "bg-selected"}`}>
                <span className="block font-semibold">{c.name}</span><span className={`block text-[0.8125rem] ${cls}`}>{t}</span>
              </button>
            );
          })}
        </div>
        <div className="min-h-0 flex-auto overflow-y-auto border-t border-line px-4">
          {chosen && FIELDS.filter((f) => !only || OFF.includes(cell(chosen, f))).map((f) => {
            const st = cell(chosen, f), [w, cls] = WORD[st], on = sel?.field === f;
            return (
              <div key={f} className="border-b border-line">
                <button type="button" aria-expanded={on} onClick={() => setSel({ site: chosen.name, field: f })} className="press flex min-h-14 w-full items-center justify-between gap-3 text-left">
                  <span className="font-semibold">{LABEL[f]}</span><span className={`font-semibold ${cls}`}>{w}</span>
                </button>
                {on && <Panel col={chosen} field={f} state={st} details={details} phone pending={pending} start={start} copy={copy} label={label} />}
              </div>
            );
          })}
          {chosen && only && !FIELDS.some((f) => OFF.includes(cell(chosen, f))) && <p className="py-7 text-green">✓ Nothing to fix on this site.</p>}
        </div>
      </div>

      {chosen && sel && rows.includes(sel.field) && (
        <section aria-label="Chosen detail" className="flex-none border-t border-line bg-[#363639] px-6 pt-4 pb-[22px] max-[760px]:hidden">
          <Panel col={chosen} field={sel.field} state={cell(chosen, sel.field)} details={details} pending={pending} start={start} copy={copy} label={label} />
        </section>
      )}
    </Dialog>
  );
}

function Panel({ col, field, state, details, phone, pending, start, copy, label }: {
  col: Col; field: Field; state: Cell; details: Details; phone?: boolean; pending: boolean;
  start: (fn: () => Promise<void>) => void; copy: (t: string, k: string) => void; label: (k: string, n: string) => string;
}) {
  const [w, cls] = WORD[state];
  const mine = field === "logo" ? "Current logo" : details[field];
  const theirs = col.says[field];
  const [a, b] = (state === "old" || state === "different") && typeof theirs === "string" ? wordDiff(mine, theirs)
    : [mine.split(/\s+/).map((t) => ({ text: t, only: false })), ({
      same: theirs ?? "", missing: "Nothing filled in.", not_used: "This site does not ask for it.", unknown: "Nobody has read this yet. Open the site and type what it says.",
      waiting: `Sent${col.sentOn ? ` on ${monthDay(col.sentOn)}` : ""}. Waiting for them to approve it.`, not_listed: "Not listed there yet.",
    } as Record<string, string>)[state]!.split(/\s+/).map((t) => ({ text: t, only: false }))];
  const act = col.id && OFF.includes(state) ? { text: "Mark as fixed", run: () => markFixed(col.id!, field) }
    : col.id && state === "not_listed" ? { text: "Mark as sent", run: () => markSent(col.id!) } : null;
  const btn = "press min-h-11 rounded-[22px] px-[18px] font-medium";
  const words = (list: { text: string; only: boolean }[], tone: "add" | "cut") =>
    list.map((x, i) => <span key={i}>{x.only ? <span className={tone === "add" ? "rounded-[4px] bg-green/25 text-green" : "rounded-[4px] bg-red/25 text-red line-through"}>{x.text}</span> : x.text} </span>);
  return (
    <div className={phone ? "pb-3.5" : ""}>
      {!phone && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 className="flex-[1_1_200px] text-lg font-bold tracking-[-0.012em]">{col.name}, {LABEL[field].toLowerCase()}: <span className={`font-semibold ${cls}`}>{w}</span></h3>
          <button type="button" onClick={() => copy(mine, "one")} className={`${btn} bg-selected-strong`}>{label("one", "Copy text")}</button>
          {col.url && <a href={col.url} target="_blank" rel="noreferrer" className={`${btn} flex items-center bg-selected-strong`}>Open {col.name}</a>}
          {act && <button type="button" disabled={pending} onClick={() => start(act.run)} className={`${btn} bg-blue-button font-semibold! text-white`}>{act.text}</button>}
        </div>
      )}
      <div className={phone ? "rounded-tile bg-well px-3.5 py-3" : "mt-3 grid grid-cols-2 gap-3"}>
        <div className={phone ? "" : "rounded-tile bg-well px-4 py-3"}>
          <div className="text-sm text-text-muted">Your details</div>
          <div className="mt-1 leading-normal break-words">{words(a, "add")}</div>
        </div>
        <div className={phone ? "mt-3" : "rounded-tile bg-well px-4 py-3"}>
          <div className="text-sm text-text-muted">On {col.name}</div>
          <div className="mt-1 leading-normal break-words">{words(b, "cut")}</div>
        </div>
      </div>
      {phone && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {act && <button type="button" disabled={pending} onClick={() => start(act.run)} className="press min-h-[46px] flex-[1_1_100%] rounded-[23px] bg-blue-button px-[18px] font-semibold text-white">{act.text}</button>}
          <button type="button" onClick={() => copy(mine, "one")} className="press min-h-[46px] flex-1 rounded-[23px] bg-button-quiet px-3 font-medium whitespace-nowrap">{label("one", "Copy text")}</button>
          {col.url && <a href={col.url} target="_blank" rel="noreferrer" className="press flex min-h-[46px] flex-1 items-center justify-center rounded-[23px] bg-button-quiet px-3 font-medium whitespace-nowrap">Open {col.name}</a>}
        </div>
      )}
    </div>
  );
}
