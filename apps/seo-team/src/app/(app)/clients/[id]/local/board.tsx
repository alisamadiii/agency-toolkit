"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useAction } from "@/components/page/Toast";
import { SubmitButton } from "@/components/page/SubmitButton";
import { addListing, saveDetails, saveNote, toggleStep, type DetailsState } from "@/app/actions/local";
import { Icon } from "@/components/Icon";
import { IconSquare } from "@/components/ui";
import type { localFor } from "@/lib/local-data";
import { COMMON_SITES, listingSummary, type Next, type StepView } from "@/lib/local-seo";
import { cellState, type Details } from "@/lib/listings";
import { CompareSheet, type Pick } from "./compare";
import { ListingSheet } from "./listing";
import { Circle, MONTH_LONG, MONTHS, monthDay, useCopy } from "./shared";

export type LocalData = Awaited<ReturnType<typeof localFor>>;

export function LocalBoard({ clientId, clientName, data }: { clientId: string; clientName: string; data: LocalData }) {
  const [compare, setCompare] = useState<Pick | null | undefined>(undefined); // undefined: closed; null: open on the worst cell
  const [editing, setEditing] = useState<string | null>(null); // a listing id
  const [pending, start] = useAction();
  const profileUrl = data.profile?.mapsUri ?? "https://business.google.com/";
  const editingRow = data.listings.find((l) => l.id === editing);

  return (
    <>
      {!data.googleConnected && <ConnectCard clientId={clientId} hasProfile={data.hasProfile} businessOk={data.businessOk} />}
      <Progress data={data} clientId={clientId} profileUrl={profileUrl} blue={data.googleConnected}
        onCompare={() => setCompare(null)} onMark={(id) => start(() => toggleStep(clientId, id))} pending={pending} />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_min(560px,100%)] flex-col gap-3">
          {data.groups.map((g, i) => (
            <Group key={g.id} group={g} startOpen={i < 3} clientId={clientId} monthName={MONTH_LONG[Number(data.today.slice(5, 7)) - 1]}
              above={g.id === "reviews" && data.profile?.reviews ? <ReviewsBox r={data.profile.reviews} url={profileUrl} /> : null}
              below={g.id === "listings" ? <ListingsTable data={data} clientId={clientId} onOpen={setEditing} onCompare={() => setCompare(null)} /> : null} />
          ))}
        </div>
        <aside className="flex min-w-0 flex-[1_1_min(300px,100%)] flex-col gap-3">
          {data.month && <MonthCard month={data.month} />}
          <DetailsCard clientId={clientId} details={data.details} suggested={data.suggestedDetails} fromGoogle={!!data.profile} />
          {data.activity.length > 0 && <ActivityCard items={data.activity} timeZone={data.timeZone} />}
        </aside>
      </div>
      {compare !== undefined && data.details && (
        <CompareSheet clientName={clientName} details={data.details} listings={data.listings} profile={data.profile} profileUrl={profileUrl}
          pick={compare} onClose={() => setCompare(undefined)} />
      )}
      {editingRow && <ListingSheet listing={editingRow} details={data.details} onClose={() => setEditing(null)} />}
    </>
  );
}

function ConnectCard({ clientId, hasProfile, businessOk }: { clientId: string; hasProfile: boolean; businessOk: boolean }) {
  const text = !businessOk
    ? "12 steps then check themselves, and you see views, calls and reviews here. The app only reads. It never changes the profile. Run pnpm google:connect --business once, then put the token on the worker."
    : "12 steps then check themselves, and you see views, calls and reviews here. The app only reads. It never changes the profile.";
  return (
    <section className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-accent/40 bg-accent-soft p-4">
      <IconSquare name="google" />
      <div className="min-w-0 flex-[1_1_300px]">
        <h2 className="text-sm font-semibold">Connect the Google Business Profile</h2>
        <p className="mt-0.5 text-[13px] text-text-soft">{text}</p>
      </div>
      {businessOk && !hasProfile && (
        <Link href={`/clients/${clientId}/settings`} className="btn btn-primary max-[760px]:flex-1">Connect Google</Link>
      )}
    </section>
  );
}

/** Ring 56: coral on `--selected`, the percent in the middle. */
function Ring({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const len = 2 * Math.PI * 24;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label={`${done} of ${total} steps done`} className="flex-none">
      <circle cx="28" cy="28" r="24" fill="none" stroke="var(--selected)" strokeWidth="5" />
      <circle cx="28" cy="28" r="24" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${((done / Math.max(total, 1)) * len).toFixed(1)} ${len.toFixed(1)}`} transform="rotate(-90 28 28)" />
      <text x="28" y="32" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="var(--text)">{pct}%</text>
    </svg>
  );
}

function Progress({ data, clientId, profileUrl, blue, onCompare, onMark, pending }: { data: LocalData; clientId: string; profileUrl: string; blue: boolean; onCompare: () => void; onMark: (id: string) => void; pending: boolean }) {
  const n: Next = data.next;
  const cls = `btn max-[760px]:flex-1 ${blue ? "btn-primary" : "btn-secondary"}`;
  const button = n.action === "compare" ? <button type="button" onClick={onCompare} className={cls}>{n.button}</button>
    : n.action === "google" ? <a href={profileUrl} target="_blank" rel="noreferrer" className={cls}>{n.button}</a>
    : n.action === "fixer" ? <Link href={`/clients/${clientId}/website`} className={cls}>{n.button}</Link>
    : n.action === "atlas" ? <Link href={`/clients/${clientId}/rankings`} className={cls}>{n.button}</Link>
    : n.action === "mark" && n.stepId ? <button type="button" disabled={pending} onClick={() => onMark(n.stepId!)} className={cls}>{n.button}</button>
    : null;
  return (
    <section aria-label="Progress" className="card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <Ring done={data.done} total={data.total} />
      <div className="min-w-0 flex-[1_1_200px]">
        <div className="text-xs text-text-muted">{data.done} of {data.total} steps done · Next step</div>
        <h2 className="mt-0.5 text-sm font-semibold">{n.title}</h2>
        <p className="mt-0.5 text-[13px] text-text-soft">{n.why}</p>
      </div>
      {button && <div className="flex max-[760px]:w-full">{button}</div>}
    </section>
  );
}

type GroupView = LocalData["groups"][number];

function Group({ group, startOpen, clientId, above, below, monthName }: { group: GroupView; startOpen: boolean; clientId: string; above: React.ReactNode; below: React.ReactNode; monthName?: string }) {
  const [open, setOpen] = useState(startOpen);
  const of = group.steps.length, full = group.done === of;
  return (
    <section aria-label={group.title} className="card overflow-clip">
      <h2 className="text-sm font-normal">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="press flex min-h-14 w-full items-center gap-3.5 px-4 py-2.5 text-left hover:bg-hover">
          <span className="min-w-0 flex-1 leading-[1.35]">
            <span className="block text-sm font-semibold">{group.title}{group.id === "month" && monthName ? ` · ${monthName}` : ""}</span>
            <span className="block text-xs text-text-muted">{group.sub}</span>
          </span>
          <span aria-hidden className="h-1 w-20 flex-none overflow-hidden rounded-full bg-selected max-[760px]:hidden">
            <span className={`block h-full rounded-full ${full ? "bg-good" : "bg-accent"}`} style={{ width: `${(group.done / of) * 100}%` }} />
          </span>
          <span className={`min-w-[44px] flex-none text-right text-xs tabular-nums ${full ? "text-good" : "text-text-muted"}`}>{full ? "✓ " : ""}{group.done} of {of}</span>
          <span className={`flex-none text-text-muted ${open ? "rotate-180" : ""}`}><Icon name="chev" /></span>
        </button>
      </h2>
      {open && (
        <>
          {above}
          <ul>
            {group.steps.map((s) => <Step key={s.id} step={s} clientId={clientId} />)}
          </ul>
          {below}
          {group.id === "reviews" && (
            <p className="border-t border-line px-4 py-3 text-xs text-text-soft">
              <span className="font-semibold text-text">House rules.</span> Ask every customer the same way. Never pay or give a discount for a review, and never ask staff or family. Google can remove the reviews and flag the profile.
            </p>
          )}
        </>
      )}
    </section>
  );
}

const STATE_WORDS: Record<StepView["state"], string> = { done: "Done", open: "Not done", auto: "Not done yet, checked by itself", waiting: "Waiting" };

function Step({ step, clientId }: { step: StepView; clientId: string }) {
  const [pending, start] = useAction();
  const [note, setNote] = useState<string | null>(null); // the note being typed
  const mine = step.tickable;
  const done = step.state === "done", waiting = step.state === "waiting";
  return (
    <li className="flex items-start gap-2 border-t border-line px-4 py-2.5 max-[760px]:px-3">
      {mine ? (
        <button type="button" role="checkbox" aria-checked={done} aria-label={step.title} disabled={pending} onClick={() => start(() => toggleStep(clientId, step.id))}
          className="press -my-[5px] -ml-[5px] grid size-7 flex-none place-items-center rounded-control hover:bg-hover"><Circle state={step.state} /></button>
      ) : (
        // A step that checks itself is not a button, by mouse or keyboard.
        <span role="img" aria-label={STATE_WORDS[step.state]} className="-my-[5px] -ml-[5px] grid size-7 flex-none place-items-center"><Circle state={step.state} /></span>
      )}
      <div className="min-w-0 flex-1 text-[13px]">
        <div className={`text-[13.5px] font-medium ${waiting ? "text-text-muted" : ""}`}>{step.title}</div>
        {!done && !waiting && <div className="mt-0.5 text-[13px] text-text-muted">{step.why}</div>}
        {!done && step.found && <div className="mt-0.5 text-[13px] break-words text-text-soft">{step.found}</div>}
        {step.note && note === null && <div className="mt-0.5 text-[13px] break-words text-text-soft">{step.note}</div>}
        {!done && !waiting && step.checkedBy && (
          <div className="mt-1 flex items-center gap-1.5 text-xs text-text-muted">
            {step.by === "fixer" && <Icon name="fixer" size={14} />}{step.by === "atlas" && <Icon name="atlas" size={14} />}{step.checkedBy}
          </div>
        )}
        {waiting && step.by === "atlas" && <div className="mt-0.5 text-xs text-text-muted">Waiting for Atlas</div>}
        {waiting && step.by === "fixer" && <div className="mt-0.5 text-xs text-text-muted">Waiting for Fixer</div>}
        {note !== null && (
          <form className="mt-2.5" action={async () => { await saveNote(clientId, step.id, note); setNote(null); }}>
            <textarea rows={2} aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you did, or what is next" maxLength={500} autoFocus
              className="field block w-full resize-y px-2.5 py-2" />
            <div className="mt-2 flex gap-2">
              <SubmitButton className="btn btn-secondary" busyText="Saving…">Save note</SubmitButton>
              <button type="button" onClick={() => setNote(null)} className="btn btn-quiet">Cancel</button>
            </div>
          </form>
        )}
      </div>
      {mine && note === null && (
        <button type="button" onClick={() => setNote(step.note ?? "")} aria-label={`${step.note ? "Change note" : "Add note"}: ${step.title}`}
          className="link flex-none whitespace-nowrap">{step.note ? "Change note" : "Add note"}</button>
      )}
    </li>
  );
}

function ListingsTable({ data, clientId, onOpen, onCompare }: { data: LocalData; clientId: string; onOpen: (id: string) => void; onCompare: () => void }) {
  const [pending, start] = useAction();
  const [other, setOther] = useState("");
  const d = data.details;
  const have = new Set(data.listings.map((l) => l.site.toLowerCase()));
  const more = COMMON_SITES.filter((x) => !have.has(x.toLowerCase())).slice(0, 4);
  const mark = (l: LocalData["listings"][number], field: "name" | "phone") => {
    if (l.status !== "live" || !d) return { text: "-", cls: "text-text-muted", label: "Not checked" };
    const s = cellState(field, d, l.says);
    return s === "same" ? { text: "✓", cls: "text-good", label: "Same" } : s === "old" ? { text: "✕", cls: "text-bad", label: "Old" }
      : s === "unknown" ? { text: "-", cls: "text-text-muted", label: "Not read yet" } : { text: "!", cls: "text-warn", label: s === "missing" ? "Missing" : "Different" };
  };
  const tone = { ok: "", warn: "text-warn", bad: "text-bad", muted: "text-text-muted" } as const;
  const statusWord = { live: ["Live", "text-good"], sent: ["Sent", "text-warn"], todo: ["Not yet", "text-text-muted"] } as const;
  return (
    <div className="border-t border-line px-4 pb-3.5">
      {data.listings.length > 0 ? (
        <table className="w-full border-separate border-spacing-0 text-[13px] [&_td]:border-b [&_td]:border-line [&_th]:border-b [&_th]:border-line">
          <thead>
            <tr className="[&>th]:pt-3 [&>th]:pb-2 [&>th]:text-left [&>th]:text-xs [&>th]:font-medium [&>th]:text-text-muted">
              <th scope="col" className="w-[25%]">Site</th>
              <th scope="col" className="w-[17%]">Status</th>
              <th scope="col" className="w-[11%] max-[760px]:hidden">Name</th>
              <th scope="col" className="w-[11%] max-[760px]:hidden">Phone</th>
              <th scope="col" className="w-[36%]">What to know</th>
            </tr>
          </thead>
          <tbody>
            {data.listings.map((l) => {
              const sum = listingSummary(l, d, monthDay);
              const [word, cls] = statusWord[l.status];
              const n = mark(l, "name"), p = mark(l, "phone");
              return (
                <tr key={l.id}>
                  <th scope="row" className="py-1 pr-2 text-left font-medium">
                    <button type="button" onClick={() => onOpen(l.id)} aria-label={`${l.site}: type what it says`}
                      className="press -ml-1.5 min-h-8 rounded-control px-1.5 text-left hover:bg-hover">{l.site}</button>
                  </th>
                  <td className={`py-[5px] pr-2 ${cls}`}>{word}</td>
                  <td className={`py-[5px] pr-2 max-[760px]:hidden ${n.cls}`} aria-label={n.label}>{n.text}</td>
                  <td className={`py-[5px] pr-2 max-[760px]:hidden ${p.cls}`} aria-label={p.label}>{p.text}</td>
                  <td className={`py-2 leading-[1.35] break-words ${tone[sum.tone]}`}>{sum.text}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p className="pt-3 text-[13px] text-text-muted">No sites yet. Add the ones where the business is listed, then type what each one says.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {d && data.listings.length + (data.profile ? 1 : 0) > 0 && (
          <button type="button" onClick={onCompare} className="btn btn-secondary">Compare listings</button>
        )}
        {more.map((m) => (
          <button key={m} type="button" disabled={pending} onClick={() => start(() => addListing(clientId, m))} aria-label={`Add ${m}`}
            className="btn btn-quiet">+ {m}</button>
        ))}
        <form className="flex gap-2" action={() => { const v = other; setOther(""); start(() => addListing(clientId, v)); }}>
          <input value={other} onChange={(e) => setOther(e.target.value)} aria-label="Another site" placeholder="Another site" maxLength={60}
            className="field h-8 w-[150px] px-2.5" />
          {other.trim() && <button className="btn btn-secondary">Add</button>}
        </form>
      </div>
      {!d && <p className="mt-2.5 text-[13px] text-warn">! Save the business details first, so each site can be compared with them.</p>}
    </div>
  );
}

function ReviewsBox({ r, url }: { r: NonNullable<NonNullable<LocalData["profile"]>["reviews"]>; url: string }) {
  return (
    <div className="mx-4 mb-3 flex flex-wrap items-center gap-x-5 gap-y-2.5 rounded-control border border-line bg-field px-3.5 py-2.5 text-[13px]">
      {r.rating !== null && <span className="text-xl font-semibold tabular-nums">{r.rating.toFixed(1)} <span aria-hidden className="text-warn">★</span></span>}
      <span className="flex-[1_1_150px] leading-[1.35]">
        <span className="block">{r.total} Google {r.total === 1 ? "review" : "reviews"}</span>
        <span className={`block text-xs ${r.waiting ? "text-warn" : "text-good"}`}>{r.waiting ? `! ${r.waiting} waiting for a reply` : "✓ Every review has a reply"}</span>
      </span>
      <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary">Open Google profile</a>
    </div>
  );
}

function MonthCard({ month }: { month: NonNullable<LocalData["month"]> }) {
  const [, m, d] = month.lastDay.split("-").map(Number) as [number, number, number];
  const prev = MONTHS[(m + 10) % 12];
  const items = ([["Views", month.views], ["Calls", month.calls], ["Site clicks", month.siteClicks]] as const).filter(([, v]) => v && v.length === 2);
  if (!items.length) return null;
  return (
    <section className="card p-4">
      <h2 className="text-sm font-semibold">Google profile this month</h2>
      <p className="mt-0.5 mb-3 text-xs text-text-muted">{MONTHS[m - 1]} 1 to {d}, compared with {prev} 1 to {d}</p>
      <div className="grid grid-cols-3 gap-2">
        {items.map(([label, v]) => {
          const [now, before] = v as number[];
          const up = now! > before!, same = now === before;
          return (
            <div key={label} className="leading-tight">
              <div className="text-xs text-text-muted">{label}</div>
              <div className="my-0.5 text-xl font-semibold tabular-nums">{now!.toLocaleString("en-US")}</div>
              <div className={`text-xs whitespace-nowrap ${same ? "text-text-muted" : up ? "text-good" : "text-bad"}`}>{same ? "No change" : `${up ? "↑" : "↓"} from ${before!.toLocaleString("en-US")}`}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const INFO: [keyof Details, string][] = [["name", "Name"], ["phone", "Phone"], ["website", "Website"], ["place", "Where"], ["hours", "Hours"]];

function DetailsCard({ clientId, details, suggested, fromGoogle }: { clientId: string; details: Details | null; suggested: Details; fromGoogle: boolean }) {
  const [edit, setEdit] = useState(!details);
  const [state, action, pending] = useActionState<DetailsState, FormData>(async (s, f) => {
    const r = await saveDetails(s, f);
    if (r.saved) setEdit(false);
    return r;
  }, { error: null, saved: false });
  const { copy, label } = useCopy();
  const v = details ?? suggested;
  const field = "field h-8 w-full px-2.5";
  return (
    <section className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Business details</h2>
          <p className="mt-0.5 text-xs text-text-muted">{details ? "Use these everywhere" : fromGoogle ? "From the Google profile. Check each line, then save" : "What every site should say"}</p>
        </div>
        {details && !edit && (
          <div className="flex flex-none gap-1.5">
            <button type="button" onClick={() => setEdit(true)} className="btn btn-quiet">Edit</button>
            <button type="button" onClick={() => copy(INFO.map(([k, l]) => `${l}: ${details[k]}`).join("\n"), "all")} className="btn btn-secondary"><Icon name="copy" />{label("all", "Copy")}</button>
          </div>
        )}
      </div>
      {edit ? (
        <form action={action} className="mt-3 flex flex-col gap-2.5">
          <input type="hidden" name="clientId" value={clientId} />
          {([["name", "Name"], ["phone", "Phone"], ["website", "Website"], ["category", "Main category"], ["place", "Where (address or areas)"], ["hours", "Hours"], ["shortText", "Short text"], ["description", "Description"]] as const).map(([k, l]) => (
            <label key={k} className="block">
              <span className="mb-1 block text-xs font-medium text-text-soft">{l}</span>
              {k === "description" || k === "shortText"
                ? <textarea name={k} defaultValue={v[k]} rows={k === "description" ? 4 : 2} maxLength={750} className="field block w-full resize-y px-2.5 py-2" />
                : <input name={k} defaultValue={v[k]} required={k === "name"} className={field} />}
            </label>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <button disabled={pending} className="btn btn-primary">{pending ? "Saving…" : "Save"}</button>
            {details && <button type="button" onClick={() => setEdit(false)} className="btn btn-quiet">Cancel</button>}
            {state.error && <span role="alert" className="text-[13px] text-warn">! {state.error}</span>}
          </div>
        </form>
      ) : details && (
        <dl className="mt-2 text-[13px]">
          {INFO.map(([k, l]) => (
            <div key={k} className="py-1.5">
              <dt className="text-xs text-text-muted">{l}</dt>
              <dd className="break-words">{details[k] || <span className="text-text-muted">Not set</span>}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

const FACE = { fixer: "fixer", atlas: "atlas", scout: "scout", pulse: "pulse", penny: "penny", sunny: "sunny", local: "local" } as const;

function ActivityCard({ items, timeZone }: { items: LocalData["activity"]; timeZone: string }) {
  return (
    <section className="card px-4 pt-4 pb-2">
      <h2 className="mb-1 text-sm font-semibold">Recent activity</h2>
      {items.map((a, i) => (
        <div key={i} className="flex items-start gap-2.5 py-2 text-[13px]">
          <span className="mt-0.5 flex-none text-text-muted"><Icon name={a.face && a.face in FACE ? FACE[a.face as keyof typeof FACE] : "user"} size={14} /></span>
          <span className="leading-[1.35]">
            <span className="block">{a.text}</span>
            <span className="text-xs text-text-muted">{new Date(a.at).toLocaleString("en-US", { timeZone, month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
          </span>
        </div>
      ))}
    </section>
  );
}
