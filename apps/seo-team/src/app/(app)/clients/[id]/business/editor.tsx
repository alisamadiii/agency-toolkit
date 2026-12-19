"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ClipboardEvent, type ReactNode } from "react";
import { Bone } from "@/components/page/Skeleton";
import { useAction } from "@/components/page/Toast";
import { addGroup, askDraft, removeGroup, saveAnswers, saveGroup } from "@/app/actions/business";
import { Segmented } from "@/components/controls";
import { Icon } from "@/components/Icon";
import { Pill } from "@/components/ui";
import { calloutChips, groupSummary, lineTone, splitPaste, splitSegment, stepStates, type AdGroup, type Answers } from "@/lib/business";
import { AD_LIM, BSTEPS, DRAFTS, draftStage, joinSegment, MINUTES_PER_STEP, promptFor, PURPOSE_Q, TIPS, UNLOCKS, type AdPart, type DraftKind } from "@/lib/business-info";
import type { BusinessData, DraftJob } from "@/lib/business-data";

const SAVE_AFTER_MS = 600;
const TONE = { muted: "text-text-muted", warn: "text-warn", bad: "text-bad" } as const;
const has = (s?: string | null) => !!s && s.trim().length > 0;
const words = (s = "") => s.trim().split(/\s+/).filter(Boolean).length;

type Props = { clientId: string; businessName: string; site: string; data: BusinessData };

export function BusinessEditor({ clientId, businessName, site, data }: Props) {
  const params = useSearchParams(), path = usePathname();
  const [a, setA] = useState<Answers>(data.answers);
  const [groups, setGroups] = useState<AdGroup[]>(data.groups);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const S = stepStates(a, groups, businessName);
  // Without ?step=, open the step that was next when the page opened. It never moves while you type.
  const [first] = useState(() => { const n = stepStates(data.answers, data.groups, businessName).next; return n < 0 ? 1 : n + 1; });
  const step = Math.min(7, Math.max(1, Number(params.get("step")) || first));
  const gi = Math.max(0, groups.findIndex((g) => g.id === params.get("group")));
  const go = (n: number, extra: Record<string, string> = {}) => {
    const q = new URLSearchParams({ step: String(n), ...extra });
    window.history.replaceState(null, "", `${path}?${q}`);
  };

  // Saving is automatic, a moment after the last change.
  const later = (key: string, fn: () => Promise<unknown>) => {
    clearTimeout(timers.current.get(key));
    setSaved("saving");
    timers.current.set(key, setTimeout(async () => {
      // A failed save keeps the text on the page; the next edit sends it again.
      try { await fn(); timers.current.delete(key); if (!timers.current.size) setSaved("saved"); }
      catch { timers.current.delete(key); setSaved("failed"); }
    }, SAVE_AFTER_MS));
  };
  useEffect(() => () => { for (const t of timers.current.values()) clearTimeout(t); }, []);
  const setAns = (patch: Answers) => {
    setA((cur) => {
      const next = { ...cur, ...patch };
      later("answers", () => saveAnswers(clientId, next));
      return next;
    });
  };
  const setGroup = (id: string, patch: Partial<AdGroup>) => {
    setGroups((cur) => {
      const next = cur.map((g) => (g.id === id ? { ...g, ...patch } : g));
      const g = next.find((x) => x.id === id)!;
      later(`group:${id}`, () => saveGroup(clientId, id, { name: g.name, niche: g.niche, keywords: g.keywords, adText: g.adText }));
      return next;
    });
  };

  const left = S.steps.filter((s) => s.kind !== "done").length;
  const B = BSTEPS[step - 1]!;
  const draftOf = (kind: DraftKind, groupId?: string) => data.drafts.find((d) => d.kind === kind && (d.groupId ?? undefined) === groupId);
  const draftBox = (kind: DraftKind, cards?: ReactNode, groupId?: string) => (
    <DraftBox kind={kind} job={draftOf(kind, groupId)} cards={cards} goStep={go}
      missing={promptFor(kind, a, businessName, groupId ? groups.find((g) => g.id === groupId) : null).missing}
      run={() => askDraft(clientId, kind, groupId)} />
  );

  let body: ReactNode = null;
  if (step === 1) body = <StepOne a={a} setAns={setAns} details={data.details} />;
  if (step === 2) {
    const segs = (a.segments ?? []).map(splitSegment);
    const setSegs = (list: { who: string; why: string }[]) => setAns({ segments: list.map(joinSegment) });
    const pool = (draftOf("segments")?.result as { groups?: { who: string; why: string }[] } | null)?.groups ?? [];
    const kept = new Set(segs.map((s) => s.who.trim().toLowerCase()));
    body = (
      <>
        {draftBox("segments", pool.length > 0 && pool.map((g) => {
          const on = kept.has(g.who.toLowerCase());
          return <KeepCard key={g.who} title={g.who} sub={g.why} on={on}
            toggle={() => setSegs(on ? segs.filter((s) => s.who.trim().toLowerCase() !== g.who.toLowerCase()) : [...segs.filter((s) => has(s.who) || has(s.why)), g])} />;
        }))}
        {!segs.length && <p className="text-[13px] text-text-muted">No groups yet. Keep some from Claude&apos;s draft, or add your own.</p>}
        {segs.map((g, i) => (
          <div key={i} className="rounded-card border border-line p-3.5">
            <div className="mb-2 flex items-center justify-between"><span className="text-xs text-text-muted">Group {i + 1}</span>
              <RemoveButton label={`Remove group ${i + 1}`} onClick={() => setSegs(segs.filter((_, j) => j !== i))} /></div>
            <Label htmlFor={`who${i}`}>Who they are</Label>
            <input id={`who${i}`} className="field h-8 w-full px-2.5" value={g.who} placeholder="Who is this group?"
              onChange={(e) => setSegs(segs.map((s, j) => (j === i ? { ...s, who: e.target.value.replace(/ — |: /g, " ") } : s)))} />
            <Label htmlFor={`why${i}`} className="mt-3">Why they&apos;re a strong match</Label>
            <textarea id={`why${i}`} rows={2} className="field w-full resize-y px-2.5 py-2" value={g.why} placeholder="What do they need that this business is good at?"
              onChange={(e) => setSegs(segs.map((s, j) => (j === i ? { ...s, why: e.target.value } : s)))} />
          </div>
        ))}
        <button type="button" className="link self-start" onClick={() => setSegs([...segs, { who: "", why: "" }])}>+ Add a group</button>
        {data.webCheck && segs.some((s) => has(s.who)) && <VerifyBox job={draftOf("verify")} run={() => askDraft(clientId, "verify")} />}
      </>
    );
  }
  if (step === 3) {
    const segs = (a.segments ?? []).map(splitSegment);
    const at = (key: string, i: number) => a[key]?.[i] ?? "";
    const put = (key: string, i: number, v: string) => { const list = [...(a[key] ?? [])]; while (list.length <= i) list.push(""); list[i] = v; setAns({ [key]: list }); };
    body = !segs.some((s) => has(s.who)) ? (
      <p className="text-[13px] text-text-muted">This step needs the audience groups first. <button type="button" className="link" onClick={() => go(2)}>Go to step 2</button></p>
    ) : (
      <>
        {draftBox("messages")}
        {segs.map((g, i) => has(g.who) && (
          <div key={i} className="rounded-card border border-line p-3.5">
            <div className="mb-2 text-[13px] font-semibold">{g.who}</div>
            <div className="grid grid-cols-2 gap-3 max-[700px]:grid-cols-1">
              <div><Label hint="The pain this group feels.">Problem</Label>
                <textarea rows={2} aria-label={`Problem for ${g.who}`} className="field w-full resize-y px-2.5 py-2" value={at("messagingProblem", i)} onChange={(e) => put("messagingProblem", i, e.target.value)} /></div>
              <div><Label hint="How the business fixes it, naming features.">Solution</Label>
                <textarea rows={2} aria-label={`Solution for ${g.who}`} className="field w-full resize-y px-2.5 py-2" value={at("messagingSolution", i)} onChange={(e) => put("messagingSolution", i, e.target.value)} /></div>
            </div>
            <Label hint="8 to 12 words, ready for a headline." className="mt-3">Key message</Label>
            <input aria-label={`Key message for ${g.who}`} className="field h-8 w-full px-2.5" value={at("messagingKeyMessage", i)} onChange={(e) => put("messagingKeyMessage", i, e.target.value)} />
            <div className={`mt-1 text-right text-xs tabular-nums ${words(at("messagingKeyMessage", i)) > 12 ? "text-bad" : "text-text-muted"}`}>{words(at("messagingKeyMessage", i))} words</div>
          </div>
        ))}
      </>
    );
  }
  if (step === 4) {
    const lines = a.taglines ?? [];
    const pool = (draftOf("taglines")?.result as { taglines?: string[] } | null)?.taglines ?? [];
    const kept = new Set(lines.map((t) => t.trim().toLowerCase()));
    body = (
      <>
        {draftBox("taglines", pool.length > 0 && pool.map((t) => {
          const on = kept.has(t.toLowerCase());
          return <KeepCard key={t} title={t} on={on} toggle={() => setAns({ taglines: on ? lines.filter((x) => x.trim().toLowerCase() !== t.toLowerCase()) : [...lines.filter(has), t] })} />;
        }))}
        <div className="text-[13px] font-medium">Kept taglines</div>
        {!lines.length && <p className="-mt-2 text-[13px] text-text-muted">None kept yet.</p>}
        <Lines values={lines} label="Tagline" placeholder={() => "e.g. Fast, friendly, done right."} onChange={(v) => setAns({ taglines: v })} addText="+ Add tagline" />
      </>
    );
  }
  if (step === 5) body = PURPOSE_Q.map(([q, hint], i) => (
    <div key={q}>
      <Label htmlFor={`pq${i}`} hint={hint}>{q}</Label>
      <textarea id={`pq${i}`} rows={2} className="field w-full resize-y px-2.5 py-2" value={a.purpose?.[i] ?? ""}
        onChange={(e) => { const list = [...(a.purpose ?? [])]; while (list.length <= i) list.push(""); list[i] = e.target.value; setAns({ purpose: list }); }} />
    </div>
  ));
  if (step === 6) body = (
    <StepKeywords groups={groups} setGroup={setGroup}
      add={async () => { const g = await addGroup(clientId); setGroups((cur) => [...cur, g as AdGroup]); }}
      remove={async (id) => { await removeGroup(clientId, id); setGroups((cur) => cur.filter((g) => g.id !== id)); }} />
  );
  if (step === 7) {
    const G = groups[gi];
    body = !G ? (
      <p className="text-[13px] text-text-muted">Ad text is written per keyword group. <button type="button" className="link" onClick={() => go(6)}>Add a group in step 6</button></p>
    ) : (
      <>
        {draftBox("ad", undefined, G.id)}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-xs text-text-muted">Keyword group</span>
          <div className="max-w-full overflow-x-auto no-scrollbar">
            <Segmented label="Keyword group" value={G.id} options={groups.map((g) => ({ id: g.id, label: g.name }))} onChange={(id) => go(7, { group: id })} />
          </div>
        </div>
        <StepAd key={G.id} g={G} features={a.features ?? []} site={site} businessName={businessName} set={(adText) => setGroup(G.id, { adText })} />
      </>
    );
  }

  return (
    <>
      <section aria-label="Progress" className="card flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3.5">
        <div className="min-w-0 flex-[1_1_320px]">
          <div className="text-[13px]"><span className="font-semibold">{S.done} of 7 done</span> <span className="text-text-muted">· {left ? `About ${left * MINUTES_PER_STEP} min left` : "All done"}</span></div>
          <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-selected"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((S.done / 7) * 100)}%` }} /></div>
          <div className="mt-2 text-xs text-text-muted">{S.next < 0 ? "Every step is done. The answers feed the website, ads and emails." : `Next up: ${BSTEPS[S.next]!.title}${UNLOCKS[S.next] ? ` · it unlocks ${UNLOCKS[S.next]}.` : "."}`}</div>
        </div>
        {S.next >= 0 && step !== S.next + 1 && <button type="button" className="btn btn-secondary" onClick={() => go(S.next + 1)}>Continue setup</button>}
      </section>

      <div className="grid grid-cols-[232px_minmax(0,1fr)] items-start gap-5 max-[900px]:grid-cols-1">
        <nav aria-label="Steps" className="card p-2 max-[900px]:no-scrollbar max-[900px]:flex max-[900px]:gap-1.5 max-[900px]:overflow-x-auto">
          {(["Brand", "Google Ads"] as const).map((part) => (
            <div key={part} className="max-[900px]:contents">
              <div className="px-2 pt-2 pb-1 text-xs font-medium text-text-muted max-[900px]:hidden">{part}</div>
              {BSTEPS.filter((x) => x.part === part).map((x) => {
                const st = S.steps[x.n - 1]!, up = S.next === x.n - 1, on = x.n === step, done = st.kind === "done";
                return (
                  <button key={x.n} type="button" onClick={() => go(x.n)} aria-current={on ? "step" : undefined}
                    className={`press flex w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left max-[900px]:w-auto max-[900px]:flex-none max-[900px]:border max-[900px]:border-line ${on ? "bg-selected" : "hover:bg-hover"}`}>
                    <span aria-hidden className={`grid size-[22px] flex-none place-items-center rounded-full text-[11px] font-semibold ${done ? "text-good" : up ? "bg-accent text-on-accent" : "bg-selected text-text-muted"}`}
                      style={done ? { background: "color-mix(in srgb, var(--good) 14%, transparent)" } : undefined}>
                      {done ? <Icon name="check" size={13} /> : x.n}
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block text-[13px] font-medium whitespace-nowrap">{x.title}</span>
                      <span className={`block text-xs whitespace-nowrap ${up ? "text-accent-text" : "text-text-muted"}`}>{done ? "Done" : up ? `Up next · ${MINUTES_PER_STEP} min` : st.note || `${MINUTES_PER_STEP} min`}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="card overflow-hidden">
            <div className="flex flex-col gap-4 px-5 pt-4 pb-5 max-[760px]:px-4">
              <header>
                <div className="text-xs text-text-muted">Step {step} of 7</div>
                <h2 className="mt-1 text-lg font-semibold">{B.title}</h2>
                <p className="mt-1 max-w-[680px] text-[13.5px] text-text-soft">{B.lead}</p>
              </header>
              {body}
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sidebar px-5 py-3 max-[760px]:px-4">
              <span className="text-xs text-text-muted" role="status">
                {saved === "failed" ? <span className="text-warn">! Not saved. Check the connection; it saves again when you type.</span> : saved === "saving" ? "Saving…" : <><span className="text-good">✓</span> {saved === "saved" ? "Saved just now" : "Saved"}</>} · Used for: {B.used}
              </span>
              <div className="flex gap-2 max-[760px]:w-full max-[760px]:[&>button]:flex-1">
                {step > 1 && <button type="button" className="btn btn-quiet" onClick={() => go(step - 1)}>Back</button>}
                <button type="button" className="btn btn-primary" title={step < 7 ? `Next: ${BSTEPS[step]!.title}` : "Back to step 1"} onClick={() => go(step < 7 ? step + 1 : 1)}>
                  {step < 7 ? "Save and continue" : "Save and finish"}
                </button>
              </div>
            </footer>
          </section>
          {TIPS[step] && (
            <section className="card px-4 py-3.5">
              <div className="text-[13px] font-semibold">{TIPS[step]!.head}</div>
              <div className="mt-2 grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
                <div><div className="text-xs font-semibold text-bad">Too vague</div><div className="text-[13px] text-text-soft">&ldquo;{TIPS[step]!.vague}&rdquo;</div></div>
                <div><div className="text-xs font-semibold text-good">Clear</div><div className="text-[13px] text-text-soft">&ldquo;{TIPS[step]!.clear}&rdquo;</div></div>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

// ---------- Steps ----------

function StepOne({ a, setAns, details }: { a: Answers; setAns: (p: Answers) => void; details: BusinessData["details"] }) {
  const hub = [["Name", details?.name], ["Phone", details?.phone], ["Address", details?.place], ["Hours", details?.hours]] as const;
  return (
    <>
      <div className="rounded-card border border-line bg-sidebar px-3.5 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-xs font-semibold">Business details</span><span className="text-xs text-text-muted">Change these on Local SEO</span></div>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] max-[560px]:grid-cols-1">
          {hub.map(([k, v]) => <div key={k}><dt className="text-xs text-text-muted">{k}</dt><dd className="break-words">{v || "—"}</dd></div>)}
        </dl>
      </div>
      <div>
        <Label htmlFor="bz-what" hint="One or two sentences, the way they'd say it to a customer at the counter.">What they sell</Label>
        <textarea id="bz-what" rows={3} className="field w-full resize-y px-2.5 py-2" value={a.productDescription?.[0] ?? ""}
          placeholder="e.g. Car repair on the Westside: oil changes, brakes and tires." onChange={(e) => setAns({ productDescription: [e.target.value] })} />
      </div>
      <div>
        <Label hint="One per line. Aim for 4 to 6: these become the ad callouts.">Features and benefits</Label>
        <Lines values={a.features?.length ? a.features : ["", "", "", ""]} label="Feature" placeholder={() => "e.g. Free brake check"} onChange={(v) => setAns({ features: v })} addText="+ Add feature" />
      </div>
      <div>
        <Label htmlFor="bz-goal" hint="What should the website and ads do in the next 3 months?">Main goal <span className="font-normal text-text-muted">· optional</span></Label>
        <input id="bz-goal" className="field h-8 w-full px-2.5" value={a.goal?.[0] ?? ""} placeholder="e.g. 20 booked jobs a month from Google" onChange={(e) => setAns({ goal: [e.target.value] })} />
      </div>
    </>
  );
}

function StepKeywords({ groups, setGroup, add, remove }: { groups: AdGroup[]; setGroup: (id: string, p: Partial<AdGroup>) => void; add: () => Promise<void>; remove: (id: string) => Promise<void> }) {
  const [pending, start] = useAction();
  const [sure, setSure] = useState<string | null>(null);
  const many = (v: number | null) => (v == null ? "—" : v.toLocaleString("en-US"));
  const money = (v: number | null) => (v == null ? "—" : `$${v.toFixed(2)}`);
  return (
    <>
      {!groups.length && <p className="text-[13px] text-text-muted">No keyword groups yet. Add one for each campaign, like &ldquo;Brake repair&rdquo;.</p>}
      {groups.map((g) => {
        const rows = g.keywords.length ? g.keywords : [{ text: "", avgMonthlySearches: null, maxCpc: null }];
        const setWords = (list: typeof rows) => setGroup(g.id, { keywords: list });
        return (
          <div key={g.id} className="overflow-hidden rounded-card border border-line">
            <div className="grid grid-cols-2 gap-3 px-3.5 pt-3.5 max-[700px]:grid-cols-1">
              <div><Label>Group name</Label><input aria-label="Group name" className="field h-8 w-full px-2.5" value={g.name} onChange={(e) => setGroup(g.id, { name: e.target.value })} /></div>
              <div><Label>Niche</Label><input aria-label={`Niche for ${g.name}`} className="field h-8 w-full px-2.5" value={g.niche} placeholder="e.g. Auto repair in Jacksonville" onChange={(e) => setGroup(g.id, { niche: e.target.value })} /></div>
            </div>
            <div className="px-3.5 pt-2.5 text-xs text-text-muted">{groupSummary(g)}</div>
            <table className="mt-2 w-full border-separate border-spacing-0 text-[13px]">
              <thead><tr className="[&>th]:border-y [&>th]:border-line [&>th]:px-3.5 [&>th]:py-2 [&>th]:text-xs [&>th]:font-medium [&>th]:text-text-muted">
                <th scope="col" className="text-left">Keyword</th><th scope="col" className="w-[90px] text-right">A month</th><th scope="col" className="w-[90px] text-right">Click cost</th><th scope="col" className="w-10"><span className="sr-only">Remove</span></th>
              </tr></thead>
              <tbody>
                {rows.map((k, j) => (
                  <tr key={j} className="[&>td]:border-b [&>td]:border-line [&>td]:px-3.5 [&>td]:py-1.5">
                    <td><input aria-label="Keyword" className="field h-8 w-full px-2.5" value={k.text} placeholder="e.g. brake repair near me"
                      onChange={(e) => setWords(rows.map((x, i) => (i === j ? { ...x, text: e.target.value, avgMonthlySearches: null, maxCpc: null } : x)))} /></td>
                    <td className={`text-right tabular-nums ${k.avgMonthlySearches == null ? "text-text-muted" : ""}`}>{many(k.avgMonthlySearches)}</td>
                    <td className={`text-right tabular-nums ${k.maxCpc == null ? "text-text-muted" : ""}`}>{money(k.maxCpc)}</td>
                    <td><RemoveButton label={`Remove ${k.text || "keyword"}`} onClick={() => setWords(rows.filter((_, i) => i !== j))} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <button type="button" className="link" onClick={() => setWords([...rows, { text: "", avgMonthlySearches: null, maxCpc: null }])}>+ Add keyword</button>
              {sure === g.id ? (
                <span className="flex items-center gap-2 text-[13px]">Delete &ldquo;{g.name}&rdquo;?
                  <button type="button" className="btn btn-quiet" onClick={() => setSure(null)}>Keep it</button>
                  <button type="button" className="btn btn-secondary text-bad" disabled={pending} aria-busy={pending} onClick={() => start(() => remove(g.id), "The group was not deleted. Try again.")}>Delete group</button></span>
              ) : <button type="button" className="link !text-bad" onClick={() => setSure(g.id)}>Delete group</button>}
            </div>
          </div>
        );
      })}
      <button type="button" className="btn btn-secondary self-start" disabled={pending} aria-busy={pending} onClick={() => start(add, "The group was not added. Try again.")}><Icon name="plus" />Add keyword group</button>
      <p className="text-xs text-text-muted">A month and Click cost come from Google&apos;s Keyword Planner through Atlas, for the client&apos;s area. Nobody types them. A dash means there is no number yet.</p>
    </>
  );
}

function StepAd({ g, features, site, businessName, set }: { g: AdGroup; features: string[]; site: string; businessName: string; set: (ad: AdGroup["adText"]) => void }) {
  const ad = g.adText;
  const rowsOf = (k: AdPart) => (ad[k].length ? ad[k] : Array(AD_LIM[k].seed).fill(""));
  const put = (k: AdPart, list: string[]) => set({ ...ad, [k]: list });
  const chips = calloutChips(features, ad.callouts);
  const h = ad.headlines.filter(has);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_300px] items-start gap-5 max-[1100px]:grid-cols-1">
      <div className="flex min-w-0 flex-col gap-3.5">
        {(Object.keys(AD_LIM) as AdPart[]).map((k) => {
          const L = AD_LIM[k], rows = rowsOf(k), filled = ad[k].filter(has).length;
          const paste = (j: number) => (e: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            const text = e.clipboardData.getData("text");
            if (!/\r?\n/.test(text.trim())) return;
            e.preventDefault();
            const parts = splitPaste(text, L.max - j);
            put(k, [...rows.slice(0, j), ...parts, ...rows.slice(j + 1)].slice(0, L.max));
          };
          return (
            <div key={k} className="rounded-card border border-line px-3.5 py-3">
              <div className="mb-2 flex flex-wrap justify-between gap-x-3 gap-y-1">
                <span className="text-[13px] font-semibold">{L.title}</span>
                <span className={`text-xs tabular-nums ${filled >= L.min ? "text-text-muted" : "text-warn"}`}>{filled} of {L.max}{L.min ? ` · at least ${L.min}` : ""} · {L.chars} letters each</span>
              </div>
              {k === "callouts" && <p className="mb-2 text-xs text-text-muted">Short extras shown under the ad. Pulled from their features in step 1, edit freely.</p>}
              <div className="flex flex-col gap-2">
                {rows.map((t, j) => {
                  const ph = `${L.one[0]!.toUpperCase()}${L.one.slice(1)} ${j + 1}`;
                  const change = (v: string) => put(k, rows.map((x, i) => (i === j ? v : x)));
                  return (
                    <div key={j} className="flex items-start gap-2">
                      {k === "descriptions"
                        ? <textarea rows={2} aria-label={ph} placeholder={ph} value={t} onPaste={paste(j)} onChange={(e) => change(e.target.value)} className="field min-w-0 flex-1 resize-y px-2.5 py-2" />
                        : <input aria-label={ph} placeholder={ph} value={t} onPaste={paste(j)} onChange={(e) => change(e.target.value)} className="field h-8 min-w-0 flex-1 px-2.5" />}
                      <span className={`w-12 flex-none pt-2 text-right text-xs tabular-nums ${TONE[lineTone(t, L.chars)]}`}>{t.length}/{L.chars}</span>
                      <RemoveButton label={`Remove ${ph}`} onClick={() => put(k, rows.filter((_, i) => i !== j))} />
                    </div>
                  );
                })}
              </div>
              {rows.length < L.max && <button type="button" className="link mt-2" onClick={() => put(k, [...rows, ""])}>+ Add {L.one}</button>}
            </div>
          );
        })}
        {chips.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs text-text-muted">Callouts from their features</div>
            <div className="flex flex-wrap gap-1.5">
              {chips.map((c) => <button key={c} type="button" onClick={() => ad.callouts.length < AD_LIM.callouts.max && put("callouts", [...ad.callouts.filter(has), c])}
                className="press rounded-full border border-dashed border-line-strong px-2.5 py-1 text-xs text-text-soft hover:bg-hover">+ {c}</button>)}
            </div>
          </div>
        )}
      </div>
      <aside aria-label="Ad preview">
        <div className="mb-2 text-xs text-text-muted">Preview · phone search</div>
        <div className="card px-3.5 py-3">
          <div className="flex items-center gap-2">
            <span aria-hidden className="grid size-6 place-items-center rounded-full bg-selected text-xs font-semibold">{businessName.trim()[0]?.toUpperCase()}</span>
            <div className="min-w-0 leading-tight"><div className="text-xs font-semibold">Sponsored</div><div className="truncate text-xs text-text-soft">{site || "yourwebsite.com"}</div></div>
          </div>
          <div className={`mt-2 text-base leading-snug break-words ${h.length ? "text-result-title" : "text-text-muted"}`}>{[0, 1, 2].map((i) => h[i] || `Headline ${i + 1}`).join(" | ")}</div>
          <div className={`mt-1.5 text-[13px] break-words ${ad.descriptions.some(has) ? "text-text-soft" : "text-text-muted"}`}>
            {ad.descriptions.find(has) || "The first description shows here. Write at least two so Google can rotate them."}
          </div>
        </div>
        <div className="mt-2 text-xs text-text-muted">Google picks which lines to show. This is one possible mix.</div>
      </aside>
    </div>
  );
}

// ---------- Parts ----------

/** The gray Claude box (design spec 8c): idle, writing (three paced steps), ready with cards, or could not write. */
function DraftBox({ kind, job, missing, cards, run, goStep }: { kind: DraftKind; job?: DraftJob; missing: { label: string; step: number }[]; cards?: ReactNode; run: () => Promise<void>; goStep: (n: number) => void }) {
  const [pending, start] = useAction();
  const [clickedAt, setClickedAt] = useState(0);
  const D = DRAFTS[kind];
  const running = job?.status === "waiting" || job?.status === "running";
  const busy = pending || running;
  const ready = !busy && job?.status === "done";
  const failed = !busy && job?.status === "failed";
  const go = () => { setClickedAt(Date.now()); start(run, "Claude could not start. Try again."); };
  // Paced from when the job was made, so a reload keeps the same step.
  const since = running && job ? Date.parse(job.at) : clickedAt;
  return (
    <div className={`rounded-card border bg-sidebar transition-[border-color] duration-200 ${busy ? "border-[color-mix(in_srgb,var(--accent)_45%,var(--line))]" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-3 px-3.5 py-3">
        <span aria-hidden className={`relative grid size-7 flex-none place-items-center rounded-control border bg-card text-accent-text ${busy ? "border-transparent" : "border-line"}`}>
          <Icon name="spark" size={14} />
          {/* While Claude works, a coral line runs around the square's own edge. */}
          {busy && <svg viewBox="0 0 28 28" className="absolute -inset-px size-7 overflow-visible"><rect x="0.5" y="0.5" width="27" height="27" rx="6.5" fill="none" stroke="var(--line)" /><rect x="0.5" y="0.5" width="27" height="27" rx="6.5" pathLength={100} fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="28 72" strokeLinecap="round" className="ai-trace" /></svg>}
        </span>
        <div className="min-w-0 flex-[1_1_220px]" role="status">
          {busy ? <Working stages={D.stages} since={since} />
            : ready ? <div key="ready" className="ai-enter"><div className="text-[13px] font-semibold">{D.title}</div><div className="text-xs text-text-muted">{D.note}</div></div>
            : failed ? <div key="failed" className="ai-enter"><div className="text-[13px] font-semibold text-warn">Claude could not write this one. Try again.</div><div className="text-xs text-text-muted">{job?.problem ?? "Nothing was saved."}</div></div>
            : <><div className="text-[13px] font-semibold">Not sure? Claude can write the first draft.</div><div className="text-xs text-text-muted">It uses everything already saved for this client.</div></>}
        </div>
        {!busy && (ready
          ? <button type="button" className="btn btn-quiet" onClick={go}>Draft again</button>
          : <button type="button" className="btn btn-secondary max-[760px]:w-full" onClick={go}><Icon name="spark" size={14} />{failed ? "Try again" : D.button}</button>)}
      </div>
      {busy && <Progress since={since} />}
      {busy && (
        <div aria-hidden className="ai-stagger flex flex-col gap-2 px-3.5 pb-3.5">
          {Array.from({ length: D.shapes }, (_, i) => (
            <div key={i} className="flex items-center gap-3 rounded-control border border-line bg-card px-3 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-2"><Bone w={`${62 - (i % 3) * 8}%`} h={11} /><Bone w={`${78 - (i % 2) * 10}%`} h={9} /></div>
              <Bone w={74} h={30} className="!rounded-[7px]" />
            </div>
          ))}
        </div>
      )}
      {missing.length > 0 && !ready && !busy && (
        <div className="mx-3.5 mb-3 rounded-control px-3 py-2.5" style={{ background: "color-mix(in srgb, var(--warn) 9%, transparent)" }}>
          <div className="text-xs font-semibold text-warn">Fill these in first for a better draft</div>
          {missing.map((m) => (
            <div key={m.label} className="mt-1 flex justify-between gap-3 text-xs"><span className="text-text-soft">{m.label}</span>
              <button type="button" className="link !text-xs" onClick={() => goStep(m.step)}>Add in step {m.step}</button></div>
          ))}
        </div>
      )}
      {ready && cards && <div className="ai-stagger flex flex-col gap-2 px-3.5 pb-3.5">{cards}</div>}
    </div>
  );
}

/** Ticks twice a second while Claude works. 0 until the first tick, which reads as "just started". */
function useNow(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** "Thinking about who needs it most…  2 of 3", each step easing in. */
function Working({ stages, since }: { stages: readonly string[]; since: number }) {
  const now = useNow();
  const { stage } = draftStage(now && since ? now - since : 0);
  return (
    <div className="flex items-start justify-between gap-3">
      <div key={stage} className="ai-enter min-w-0">
        <div className="text-[13px] font-semibold">{stages[stage]}</div>
        <div className="text-xs text-text-muted">About 20 seconds. You can keep editing.</div>
      </div>
      <span className="flex-none pt-px text-xs text-text-muted tabular-nums">{stage + 1} of {stages.length}</span>
    </div>
  );
}

/** The thin coral line under the head. Never full until the answer is in. */
function Progress({ since }: { since: number }) {
  const now = useNow();
  const { percent } = draftStage(now && since ? now - since : 0);
  return (
    <div className="mx-3.5 mb-3 h-0.5 overflow-hidden rounded-full bg-line">
      <div className="ai-bar h-full rounded-full bg-accent" style={{ width: `${Math.max(4, percent)}%` }} />
    </div>
  );
}

function KeepCard({ title, sub, on, toggle }: { title: string; sub?: string; on: boolean; toggle: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-control border border-line bg-card px-3 py-2.5 max-[560px]:flex-wrap">
      <div className="min-w-0 flex-1"><div className="text-[13px] font-medium break-words">{title}</div>{sub && <div className="mt-0.5 text-xs text-text-muted">{sub}</div>}</div>
      <button type="button" aria-pressed={on} onClick={toggle} className={`btn max-[560px]:w-full ${on ? "btn-primary" : "btn-secondary"}`}>
        <Icon name={on ? "check" : "plus"} size={14} />{on ? "Kept" : "Keep"}
      </button>
    </div>
  );
}

/** The competitor check. Only shows while the owner allows web search (off for now). */
function VerifyBox({ job, run }: { job?: DraftJob; run: () => Promise<void> }) {
  const [pending, start] = useAction();
  const busy = pending || job?.status === "waiting" || job?.status === "running";
  const results = job?.status === "done" ? ((job.result as { results?: { who: string; verdict: "validated" | "partly" | "not"; summary: string }[] })?.results ?? []) : [];
  const V = { validated: ["Validated", "good"], partly: ["Partly validated", "warn"], not: ["Not validated", "bad"] } as const;
  return (
    <div className="rounded-card border border-line bg-sidebar px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div><div className="text-[13px] font-semibold">Check them against competitors</div><div className="text-xs text-text-muted">Claude looks for real shops that clearly speak to each group.</div></div>
        {busy ? <span className="text-xs text-text-muted" role="status">Checking…</span> : <button type="button" className="btn btn-secondary" onClick={() => start(run)}>{results.length ? "Check again" : "Check them"}</button>}
      </div>
      {job?.status === "failed" && <p className="mt-2 text-[13px] text-warn">Claude could not write this one. Try again.</p>}
      {results.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2.5">
          {results.map((r) => <li key={r.who} className="flex items-start gap-2.5"><Pill tone={V[r.verdict][1]}>{V[r.verdict][0]}</Pill>
            <div className="min-w-0"><div className="text-[13px] font-medium">{r.who}</div><div className="text-xs text-text-muted">{r.summary}</div></div></li>)}
        </ul>
      )}
    </div>
  );
}

function Lines({ values, label, placeholder, onChange, addText }: { values: string[]; label: string; placeholder: (i: number) => string; onChange: (v: string[]) => void; addText: string }) {
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2">
        {values.map((v, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="w-5 flex-none text-right text-xs text-text-muted tabular-nums">{i + 1}</span>
            <input aria-label={`${label} ${i + 1}`} className="field h-8 min-w-0 flex-1 px-2.5" value={v} placeholder={placeholder(i)} onChange={(e) => onChange(values.map((x, j) => (j === i ? e.target.value : x)))} />
            <RemoveButton label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(values.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ol>
      <button type="button" className="link self-start" onClick={() => onChange([...values, ""])}>{addText}</button>
    </div>
  );
}

function Label({ children, hint, htmlFor, className = "" }: { children: ReactNode; hint?: string; htmlFor?: string; className?: string }) {
  return (
    <div className={`mb-1.5 ${className}`}>
      {htmlFor ? <label htmlFor={htmlFor} className="block text-[13px] font-medium">{children}</label> : <div className="text-[13px] font-medium">{children}</div>}
      {hint && <div className="text-xs text-text-muted">{hint}</div>}
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title="Remove" onClick={onClick}
      className="press grid size-8 flex-none place-items-center rounded-control text-text-muted hover:bg-hover hover:text-text"><Icon name="x" size={14} /></button>
  );
}
