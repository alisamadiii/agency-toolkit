"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { addListing, saveDetails, saveNote, toggleStep, type DetailsState } from "@/app/actions/local";
import { Emoji } from "@/components/controls";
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
  const [pending, start] = useTransition();
  const profileUrl = data.profile?.mapsUri ?? "https://business.google.com/";
  const editingRow = data.listings.find((l) => l.id === editing);

  return (
    <>
      {!data.googleConnected && <ConnectCard clientId={clientId} hasProfile={data.hasProfile} businessOk={data.businessOk} />}
      <Progress data={data} clientId={clientId} profileUrl={profileUrl} blue={data.googleConnected}
        onCompare={() => setCompare(null)} onMark={(id) => start(() => toggleStep(clientId, id))} pending={pending} />
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_min(560px,100%)] flex-col gap-3.5">
          {data.groups.map((g, i) => (
            <Group key={g.id} group={g} startOpen={i < 3} clientId={clientId} monthName={MONTH_LONG[Number(data.today.slice(5, 7)) - 1]}
              above={g.id === "reviews" && data.profile?.reviews ? <ReviewsBox r={data.profile.reviews} url={profileUrl} /> : null}
              below={g.id === "listings" ? <ListingsTable data={data} clientId={clientId} onOpen={setEditing} onCompare={() => setCompare(null)} /> : null} />
          ))}
        </div>
        <aside className="flex min-w-0 flex-[1_1_min(320px,100%)] flex-col gap-3.5">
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
    <section className="flex flex-wrap items-center gap-x-6 gap-y-3.5 rounded-card bg-card p-5">
      <div className="min-w-0 flex-[1_1_300px]">
        <h2 className="text-xl leading-tight font-bold tracking-[-0.015em]">Connect the Google Business Profile</h2>
        <p className="mt-1 text-text-soft">{text}</p>
      </div>
      {businessOk && !hasProfile && (
        <Link href={`/clients/${clientId}/settings`} className="press flex min-h-[46px] items-center rounded-[23px] bg-blue-button px-[22px] font-semibold text-white max-[760px]:flex-1 max-[760px]:justify-center">Connect Google</Link>
      )}
    </section>
  );
}

function Ring({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const len = 2 * Math.PI * 39;
  return (
    <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={`${done} of ${total} steps done`} className="flex-none">
      <circle cx="46" cy="46" r="39" fill="none" stroke="#48484a" strokeWidth="9" />
      <circle cx="46" cy="46" r="39" fill="none" className="stroke-green" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${((done / Math.max(total, 1)) * len).toFixed(1)} ${len.toFixed(1)}`} transform="rotate(-90 46 46)" />
      <text x="46" y="53" textAnchor="middle" fontSize="20" fontWeight="700" className="fill-text">{pct}%</text>
    </svg>
  );
}

function Progress({ data, clientId, profileUrl, blue, onCompare, onMark, pending }: { data: LocalData; clientId: string; profileUrl: string; blue: boolean; onCompare: () => void; onMark: (id: string) => void; pending: boolean }) {
  const n: Next = data.next;
  const cls = `press flex min-h-[46px] items-center justify-center rounded-[23px] px-[22px] font-semibold text-white max-[760px]:flex-1 ${blue ? "bg-blue-button" : "bg-button-second"}`;
  const button = n.action === "compare" ? <button type="button" onClick={onCompare} className={cls}>{n.button}</button>
    : n.action === "google" ? <a href={profileUrl} target="_blank" rel="noreferrer" className={cls}>{n.button}</a>
    : n.action === "fixer" ? <Link href={`/clients/${clientId}/fixer`} className={cls}>{n.button}</Link>
    : n.action === "atlas" ? <Link href={`/clients/${clientId}/atlas`} className={cls}>{n.button}</Link>
    : n.action === "mark" && n.stepId ? <button type="button" disabled={pending} onClick={() => onMark(n.stepId!)} className={cls}>{n.button}</button>
    : null;
  return (
    <section aria-label="Progress" className="flex flex-wrap items-center gap-x-[22px] gap-y-4 rounded-card bg-card p-5">
      <Ring done={data.done} total={data.total} />
      <div className="min-w-0 flex-[1_1_200px]">
        <div className="text-[0.9375rem] text-text-muted">{data.done} of {data.total} steps done</div>
        <h2 className="mt-0.5 mb-1 text-xl leading-tight font-bold tracking-[-0.015em]">{n.title}</h2>
        <p className="text-text-soft">{n.why}</p>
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
    <section aria-label={group.title} className="overflow-clip rounded-card bg-card">
      <h2 className="text-base font-normal">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
          className="press flex min-h-[76px] w-full items-center gap-4 rounded-card px-5 py-3.5 text-left">
          <span className="min-w-0 flex-1 leading-[1.3]">
            <span className="block text-lg font-bold tracking-[-0.012em]">{group.title}{group.id === "month" && monthName ? ` · ${monthName}` : ""}</span>
            <span className="mt-0.5 block text-[0.9375rem] text-text-muted">{group.sub}</span>
          </span>
          <span aria-hidden className="h-1.5 w-[88px] flex-none overflow-hidden rounded-[3px] bg-button-quiet max-[760px]:hidden">
            <span className={`block h-full rounded-[3px] ${full ? "bg-green" : "bg-text"}`} style={{ width: `${(group.done / of) * 100}%` }} />
          </span>
          <span className={`min-w-[52px] flex-none text-right font-semibold tabular-nums ${full ? "text-green" : ""}`}>{full ? "✓ " : ""}{group.done} of {of}</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className={`flex-none stroke-text-muted ${open ? "rotate-180" : ""}`} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </h2>
      {open && (
        <>
          {above}
          <ul className="px-5">
            {group.steps.map((s) => <Step key={s.id} step={s} clientId={clientId} />)}
          </ul>
          {below}
          {group.id === "reviews" && (
            <p className="mx-5 mb-[18px] border-t border-line pt-3.5 text-[0.9375rem] text-text-soft">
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
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null); // the note being typed
  const mine = step.tickable;
  const done = step.state === "done", waiting = step.state === "waiting";
  return (
    <li className="flex items-start gap-1.5 border-t border-line py-2">
      {mine ? (
        <button type="button" role="checkbox" aria-checked={done} aria-label={step.title} disabled={pending} onClick={() => start(() => toggleStep(clientId, step.id))}
          className="press -ml-[9px] grid size-11 flex-none place-items-center rounded-full"><Circle state={step.state} /></button>
      ) : (
        // A step that checks itself is not a button, by mouse or keyboard.
        <span role="img" aria-label={STATE_WORDS[step.state]} className="-ml-[9px] grid size-11 flex-none place-items-center"><Circle state={step.state} /></span>
      )}
      <div className="min-w-0 flex-1 pt-[9px] pb-[7px]">
        <div className={`font-semibold ${waiting ? "text-text-muted" : ""}`}>{step.title}</div>
        {!done && !waiting && <div className="mt-0.5 text-[0.9375rem] text-text-muted">{step.why}</div>}
        {!done && step.found && <div className="mt-0.5 text-[0.9375rem] break-words text-text-soft">{step.found}</div>}
        {step.note && note === null && <div className="mt-0.5 text-[0.9375rem] break-words text-text-soft">{step.note}</div>}
        {!done && !waiting && step.checkedBy && (
          <div className="mt-1 flex items-center gap-1.5 text-sm text-text-muted">
            {step.by === "fixer" && <Emoji name="fixer" size={22} />}{step.by === "atlas" && <Emoji name="atlas" size={22} />}{step.checkedBy}
          </div>
        )}
        {waiting && step.by === "atlas" && <div className="mt-0.5 text-sm text-text-muted">Waiting for Atlas</div>}
        {waiting && step.by === "fixer" && <div className="mt-0.5 text-sm text-text-muted">Waiting for Fixer</div>}
        {note !== null && (
          <form className="mt-2.5" action={async () => { await saveNote(clientId, step.id, note); setNote(null); }}>
            <textarea rows={2} aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you did, or what is next" maxLength={500} autoFocus
              className="block w-full resize-y rounded-tile border border-field-line bg-well px-3.5 py-3" />
            <div className="mt-2 flex gap-2">
              <button className="press min-h-11 rounded-[22px] bg-button-second px-[18px] font-semibold text-white">Save note</button>
              <button type="button" onClick={() => setNote(null)} className="press min-h-11 rounded-[22px] bg-button-quiet px-[18px] font-medium">Cancel</button>
            </div>
          </form>
        )}
      </div>
      {mine && note === null && (
        <button type="button" onClick={() => setNote(step.note ?? "")} aria-label={`${step.note ? "Change note" : "Add note"}: ${step.title}`}
          className="press -mr-2.5 min-h-11 flex-none rounded-row px-2.5 text-[0.9375rem] whitespace-nowrap text-blue-text">{step.note ? "Change note" : "Add note"}</button>
      )}
    </li>
  );
}

function ListingsTable({ data, clientId, onOpen, onCompare }: { data: LocalData; clientId: string; onOpen: (id: string) => void; onCompare: () => void }) {
  const [pending, start] = useTransition();
  const [other, setOther] = useState("");
  const d = data.details;
  const have = new Set(data.listings.map((l) => l.site.toLowerCase()));
  const more = COMMON_SITES.filter((x) => !have.has(x.toLowerCase())).slice(0, 4);
  const mark = (l: LocalData["listings"][number], field: "name" | "phone") => {
    if (l.status !== "live" || !d) return { text: "-", cls: "text-text-muted", label: "Not checked" };
    const s = cellState(field, d, l.says);
    return s === "same" ? { text: "✓", cls: "text-green", label: "Same" } : s === "old" ? { text: "✕", cls: "text-red", label: "Old" }
      : s === "unknown" ? { text: "-", cls: "text-text-muted", label: "Not read yet" } : { text: "!", cls: "text-amber", label: s === "missing" ? "Missing" : "Different" };
  };
  const tone = { ok: "", warn: "text-amber", bad: "text-red", muted: "text-text-muted" } as const;
  const statusWord = { live: ["Live", "text-green"], sent: ["Sent", "text-amber"], todo: ["Not yet", "text-text-muted"] } as const;
  return (
    <div className="border-t border-line px-5 pb-[18px]">
      {data.listings.length > 0 ? (
        <table className="w-full border-separate border-spacing-0 text-[0.9375rem] [&_td]:border-b [&_td]:border-line [&_th]:border-b [&_th]:border-line">
          <thead>
            <tr className="[&>th]:pt-3 [&>th]:pb-2.5 [&>th]:text-left [&>th]:font-normal [&>th]:text-text-muted">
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
                  <th scope="row" className="py-[5px] pr-2 text-left font-semibold">
                    <button type="button" onClick={() => onOpen(l.id)} aria-label={`${l.site}: type what it says`}
                      className="press -ml-2.5 min-h-11 rounded-row px-2.5 py-1 text-left">{l.site}</button>
                  </th>
                  <td className={`py-[5px] pr-2 ${cls}`}>{word}</td>
                  <td className={`py-[5px] pr-2 max-[760px]:hidden ${n.cls}`} aria-label={n.label}>{n.text}</td>
                  <td className={`py-[5px] pr-2 max-[760px]:hidden ${p.cls}`} aria-label={p.label}>{p.text}</td>
                  <td className={`py-2.5 leading-[1.35] break-words ${tone[sum.tone]}`}>{sum.text}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p className="pt-3.5 text-[0.9375rem] text-text-muted">No sites yet. Add the ones where the business is listed, then type what each one says.</p>}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        {d && data.listings.length + (data.profile ? 1 : 0) > 0 && (
          <button type="button" onClick={onCompare} className="press min-h-11 rounded-[22px] bg-button-second px-5 font-semibold text-white">Compare listings</button>
        )}
        {more.map((m) => (
          <button key={m} type="button" disabled={pending} onClick={() => start(() => addListing(clientId, m))} aria-label={`Add ${m}`}
            className="press min-h-11 rounded-[22px] bg-selected px-4 text-[0.9375rem]">+ {m}</button>
        ))}
        <form className="flex gap-2" action={() => { const v = other; setOther(""); start(() => addListing(clientId, v)); }}>
          <input value={other} onChange={(e) => setOther(e.target.value)} aria-label="Another site" placeholder="Another site" maxLength={60}
            className="min-h-11 w-[150px] rounded-field border border-field-line bg-well px-3 text-[0.9375rem]" />
          {other.trim() && <button className="press min-h-11 rounded-[22px] bg-selected px-4 text-[0.9375rem]">Add</button>}
        </form>
      </div>
      {!d && <p className="mt-2.5 text-[0.9375rem] text-amber">! Save the business details first, so each site can be compared with them.</p>}
    </div>
  );
}

function ReviewsBox({ r, url }: { r: NonNullable<NonNullable<LocalData["profile"]>["reviews"]>; url: string }) {
  return (
    <div className="mx-5 mb-3.5 flex flex-wrap items-center gap-x-5 gap-y-2.5 rounded-well bg-well px-4 py-3.5">
      {r.rating !== null && <span className="text-2xl font-bold tracking-[-0.02em]">{r.rating.toFixed(1)} <span aria-hidden className="text-amber">★</span></span>}
      <span className="flex-[1_1_150px] leading-[1.35]">
        <span className="block">{r.total} Google {r.total === 1 ? "review" : "reviews"}</span>
        <span className={`block text-[0.9375rem] ${r.waiting ? "text-amber" : "text-green"}`}>{r.waiting ? `! ${r.waiting} waiting for a reply` : "✓ Every review has a reply"}</span>
      </span>
      <a href={url} target="_blank" rel="noreferrer" className="press flex min-h-11 items-center rounded-[22px] bg-button-quiet px-[18px] font-medium">Open Google profile</a>
    </div>
  );
}

function MonthCard({ month }: { month: NonNullable<LocalData["month"]> }) {
  const [, m, d] = month.lastDay.split("-").map(Number) as [number, number, number];
  const prev = MONTHS[(m + 10) % 12];
  const items = ([["Views", month.views], ["Calls", month.calls], ["Site clicks", month.siteClicks]] as const).filter(([, v]) => v && v.length === 2);
  if (!items.length) return null;
  return (
    <section className="rounded-card bg-card p-5">
      <h2 className="text-lg font-bold tracking-[-0.012em]">Google profile this month</h2>
      <p className="mt-0.5 mb-3 text-sm text-text-muted">{MONTHS[m - 1]} 1 to {d}, compared with {prev} 1 to {d}</p>
      <div className="grid grid-cols-3 gap-2">
        {items.map(([label, v]) => {
          const [now, before] = v as number[];
          const up = now! > before!, same = now === before;
          return (
            <div key={label} className="leading-tight">
              <div className="text-sm text-text-soft">{label}</div>
              <div className="my-0.5 text-[1.625rem] font-bold tracking-[-0.02em]">{now!.toLocaleString("en-US")}</div>
              <div className={`text-sm whitespace-nowrap ${same ? "text-text-muted" : up ? "text-green" : "text-red"}`}>{same ? "No change" : `${up ? "↑" : "↓"} from ${before!.toLocaleString("en-US")}`}</div>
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
  const field = "min-h-11 w-full rounded-field border border-field-line bg-well px-3";
  return (
    <section className="rounded-card bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.012em]">Business details</h2>
          <p className="mt-0.5 text-sm text-text-muted">{details ? "Use these everywhere" : fromGoogle ? "From the Google profile. Check each line, then save" : "What every site should say"}</p>
        </div>
        {details && !edit && (
          <div className="flex flex-none gap-1.5">
            <button type="button" onClick={() => setEdit(true)} className="press min-h-11 rounded-[22px] bg-button-quiet px-4 font-medium">Edit</button>
            <button type="button" onClick={() => copy(INFO.map(([k, l]) => `${l}: ${details[k]}`).join("\n"), "all")} className="press min-h-11 rounded-[22px] bg-button-quiet px-4 font-medium">{label("all", "Copy")}</button>
          </div>
        )}
      </div>
      {edit ? (
        <form action={action} className="mt-3 flex flex-col gap-2.5">
          <input type="hidden" name="clientId" value={clientId} />
          {([["name", "Name"], ["phone", "Phone"], ["website", "Website"], ["category", "Main category"], ["place", "Where (address or areas)"], ["hours", "Hours"], ["shortText", "Short text"], ["description", "Description"]] as const).map(([k, l]) => (
            <label key={k} className="block">
              <span className="text-sm text-text-muted">{l}</span>
              {k === "description" || k === "shortText"
                ? <textarea name={k} defaultValue={v[k]} rows={k === "description" ? 4 : 2} maxLength={750} className={`${field} block resize-y py-2.5`} />
                : <input name={k} defaultValue={v[k]} required={k === "name"} className={field} />}
            </label>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <button disabled={pending} className="press min-h-11 rounded-[22px] bg-blue-button px-5 font-semibold text-white">{pending ? "Saving…" : "Save"}</button>
            {details && <button type="button" onClick={() => setEdit(false)} className="press min-h-11 rounded-[22px] bg-button-quiet px-4 font-medium">Cancel</button>}
            {state.error && <span role="alert" className="text-amber">! {state.error}</span>}
          </div>
        </form>
      ) : details && (
        <dl className="mt-3">
          {INFO.map(([k, l]) => (
            <div key={k} className="py-[7px]">
              <dt className="text-sm text-text-muted">{l}</dt>
              <dd className="font-medium break-words">{details[k] || <span className="text-text-muted">Not set</span>}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function ActivityCard({ items, timeZone }: { items: LocalData["activity"]; timeZone: string }) {
  return (
    <section className="rounded-card bg-card px-5 pt-5 pb-2.5">
      <h2 className="mb-1 text-lg font-bold tracking-[-0.012em]">Recent activity</h2>
      {items.map((a, i) => (
        <div key={i} className="flex items-start gap-3 py-2.5">
          <span className="size-[30px] flex-none">{a.face && <Emoji name={a.face} size={30} />}</span>
          <span className="leading-[1.35]">
            <span className="block">{a.text}</span>
            <span className="text-sm text-text-muted">{new Date(a.at).toLocaleString("en-US", { timeZone, month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
          </span>
        </div>
      ))}
    </section>
  );
}
