"use client";
import { useState } from "react";
import { useAction } from "@/components/page/Toast";
import { markFixed, markSent } from "@/app/actions/local";
import { Switch } from "@/components/controls";
import { Icon } from "@/components/Icon";
import { Dialog } from "@/components/page/Dialog";
import { cellState, FIELDS, score, wordDiff, type CellState, type Details, type Field, type Says } from "@/lib/listings";
import type { ListingRow, ProfileSnapshot } from "@/lib/local-seo";
import { monthDay, useCopy } from "./shared";

export type Pick = { site: string; field: Field };
type Col = { id: string | null; name: string; status: "todo" | "sent" | "live"; says: Says; url: string | null; sentOn: string | null };
type Cell = CellState | "waiting" | "not_listed";

const LABEL: Record<Field, string> = { name: "Name", phone: "Phone", website: "Website", category: "Category", place: "Where", hours: "Hours", shortText: "Short text", description: "Description", logo: "Logo" };
const WORD: Record<Cell, [string, string]> = {
  same: ["✓ Same", "text-good"], different: ["! Different", "text-warn"], old: ["✕ Old", "text-bad"], missing: ["! Missing", "text-warn"],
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
  const [pending, start] = useAction();
  const { copy, label } = useCopy();
  const total = cols.reduce((n, c) => n + FIELDS.filter((f) => OFF.includes(cell(c, f))).length, 0);
  const rows = FIELDS.filter((f) => !only || cols.some((c) => OFF.includes(cell(c, f))));
  const head = (c: Col): [string, string] => {
    if (c.status === "todo") return ["Not listed yet", "text-text-muted"];
    if (c.status === "sent") return ["Waiting for them", "text-text-muted"];
    const s = score(details, c.says);
    if (!s.of) return ["Not read yet", "text-text-muted"];
    return [`${s.same === s.of ? "✓ " : ""}${s.same} of ${s.of} match`, s.old ? "text-bad" : s.same < s.of ? "text-warn" : "text-good"];
  };
  const rank = (c: Col) => ["text-bad", "text-warn", "text-good", "text-text-muted"].indexOf(head(c)[1]);
  const chosen = sel ? cols.find((c) => c.name === sel.site) : undefined;

  return (
    <Dialog label="Compare listings" onClose={onClose}
      className="absolute inset-x-12 inset-y-10 mx-auto flex max-w-[1320px] flex-col overflow-clip rounded-sheet border border-line bg-card shadow-card max-[760px]:inset-0 max-[760px]:rounded-none max-[760px]:border-0">
      <header className="flex flex-none flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3.5 max-[760px]:px-4">
        <div className="min-w-0 flex-[1_1_260px]">
          <h2 className="text-sm font-semibold">Compare listings</h2>
          <p className={`mt-0.5 text-[13px] ${total ? "text-warn" : "text-good"}`}>{total ? `${total} ${total === 1 ? "thing" : "things"} to fix for ${clientName}` : `✓ Everything matches for ${clientName}`}</p>
        </div>
        <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-[13px]">Only show differences<Switch checked={only} onChange={(e) => setOnly(e.target.checked)} /></label>
        <button type="button" onClick={onClose} className="btn btn-secondary">Done</button>
      </header>

      {/* Desktop: "Detail" and "Your details" stay put while the sites scroll sideways. */}
      <div className="min-h-0 flex-auto overflow-auto border-t border-line max-[760px]:hidden">
        {rows.length === 0 ? <p className="px-5 py-8 text-[13px] text-good">✓ Everything matches.</p> : (
          <table className="border-separate border-spacing-0 text-left text-[13px]">
            <thead>
              <tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-[2] [&>th]:border-b [&>th]:border-line [&>th]:bg-card [&>th]:px-3 [&>th]:pt-3 [&>th]:pb-2.5 [&>th]:align-top">
                <th scope="col" className="left-0 z-[3]! w-[148px] min-w-[148px] pl-5! text-xs font-medium text-text-muted">Detail</th>
                <th scope="col" className="left-[148px] z-[3]! w-[238px] min-w-[238px] bg-sidebar! font-semibold">Your details<span className="block text-xs font-normal text-text-muted">What every site should say</span></th>
                {cols.map((c) => { const [t, cls] = head(c); return <th key={c.name} scope="col" className="min-w-[155px] font-semibold">{c.name}<span className={`block text-xs font-normal ${cls}`}>{t}</span></th>; })}
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f} className="[&>*]:border-b [&>*]:border-line [&>*]:px-3 [&>*]:py-2 [&>*]:align-top">
                  <th scope="row" className="sticky left-0 z-[1] bg-card py-3! pl-5! font-medium">{LABEL[f]}</th>
                  <td className="sticky left-[148px] z-[1] bg-sidebar py-3! break-words">{f === "logo" ? "Current logo" : details[f] || <span className="text-text-muted">Not set</span>}</td>
                  {cols.map((c) => {
                    const st = cell(c, f), [w, cls] = WORD[st], on = sel?.site === c.name && sel.field === f;
                    const v = st === "old" || st === "different" ? c.says[f] : null;
                    return (
                      <td key={c.name}>
                        <button type="button" onClick={() => setSel({ site: c.name, field: f })} aria-pressed={on} aria-label={`${c.name}, ${LABEL[f]}: ${w}`}
                          className={`press -mx-1.5 block min-h-9 w-[calc(100%+12px)] rounded-control px-1.5 py-1 text-left ${on ? "bg-accent-soft ring-1 ring-accent" : "hover:bg-hover"}`}>
                          <span className={`block font-medium ${cls} ${st === "not_used" || st === "unknown" || st === "waiting" || st === "not_listed" ? "font-normal!" : ""}`}>{w}</span>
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
        <div role="group" aria-label="Site" className="no-scrollbar flex flex-none gap-1.5 overflow-x-auto px-4 pb-3">
          {[...cols].sort((a, b) => rank(a) - rank(b)).map((c) => {
            const [t, cls] = head(c), on = chosen?.name === c.name;
            return (
              <button key={c.name} type="button" aria-pressed={on} onClick={() => setSel({ site: c.name, field: FIELDS.find((f) => OFF.includes(cell(c, f))) ?? "name" })}
                className={`press min-h-11 flex-none rounded-control border px-3 py-1 text-left leading-tight whitespace-nowrap ${on ? "border-accent bg-accent-soft" : "border-line bg-card"}`}>
                <span className="block text-[13px] font-semibold">{c.name}</span><span className={`block text-xs ${cls}`}>{t}</span>
              </button>
            );
          })}
        </div>
        <div className="min-h-0 flex-auto overflow-y-auto border-t border-line px-4">
          {chosen && FIELDS.filter((f) => !only || OFF.includes(cell(chosen, f))).map((f) => {
            const st = cell(chosen, f), [w, cls] = WORD[st], on = sel?.field === f;
            return (
              <div key={f} className="border-b border-line">
                <button type="button" aria-expanded={on} onClick={() => setSel({ site: chosen.name, field: f })} className="press flex min-h-12 w-full items-center justify-between gap-3 text-left text-[13px]">
                  <span className="font-medium">{LABEL[f]}</span><span className={`font-medium ${cls}`}>{w}</span>
                </button>
                {on && <Panel col={chosen} field={f} state={st} details={details} phone pending={pending} start={start} copy={copy} label={label} />}
              </div>
            );
          })}
          {chosen && only && !FIELDS.some((f) => OFF.includes(cell(chosen, f))) && <p className="py-6 text-[13px] text-good">✓ Nothing to fix on this site.</p>}
        </div>
      </div>

      {chosen && sel && rows.includes(sel.field) && (
        <section aria-label="Chosen detail" className="flex-none border-t border-line bg-sidebar px-5 pt-3.5 pb-4 max-[760px]:hidden">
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
  const words = (list: { text: string; only: boolean }[], tone: "add" | "cut") =>
    list.map((x, i) => <span key={i}>{x.only ? <span className={tone === "add" ? "rounded-[4px] bg-diff-add-bg px-0.5 text-diff-add-text" : "rounded-[4px] bg-diff-cut-bg px-0.5 text-diff-cut-text line-through"}>{x.text}</span> : x.text} </span>);
  return (
    <div className={phone ? "pb-3.5" : ""}>
      {!phone && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 className="flex-[1_1_200px] text-sm font-semibold">{col.name}, {LABEL[field].toLowerCase()}: <span className={`font-semibold ${cls}`}>{w}</span></h3>
          <button type="button" onClick={() => copy(mine, "one")} className="btn btn-secondary"><Icon name="copy" />{label("one", "Copy text")}</button>
          {col.url && <a href={col.url} target="_blank" rel="noreferrer" className="btn btn-secondary"><Icon name="ext" />Open {col.name}</a>}
          {act && <button type="button" disabled={pending} onClick={() => start(act.run)} className="btn btn-primary">{act.text}</button>}
        </div>
      )}
      <div className={phone ? "rounded-control border border-line bg-card px-3 py-2.5 text-[13px]" : "mt-3 grid grid-cols-2 gap-3 text-[13px]"}>
        <div className={phone ? "" : "rounded-control border border-line bg-card px-3.5 py-2.5"}>
          <div className="text-xs text-text-muted">Your details</div>
          <div className="mt-1 leading-normal break-words">{words(a, "add")}</div>
        </div>
        <div className={phone ? "mt-3" : "rounded-control border border-line bg-card px-3.5 py-2.5"}>
          <div className="text-xs text-text-muted">On {col.name}</div>
          <div className="mt-1 leading-normal break-words">{words(b, "cut")}</div>
        </div>
      </div>
      {phone && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {act && <button type="button" disabled={pending} onClick={() => start(act.run)} className="btn btn-primary flex-[1_1_100%]">{act.text}</button>}
          <button type="button" onClick={() => copy(mine, "one")} className="btn btn-secondary flex-1 whitespace-nowrap">{label("one", "Copy text")}</button>
          {col.url && <a href={col.url} target="_blank" rel="noreferrer" className="btn btn-secondary flex-1 whitespace-nowrap">Open {col.name}</a>}
        </div>
      )}
    </div>
  );
}
