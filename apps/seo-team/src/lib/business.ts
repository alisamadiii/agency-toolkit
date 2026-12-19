/**
 * Business tab: step status, prompt filling and pasted-line cleanup.
 * Source of truth for labels, limits and prompts: build/business-info-export.md (the Client Hub export).
 */
export type Answers = Record<string, string[]>;
export type Keyword = { text: string; avgMonthlySearches: number | null; maxCpc: number | null };
export type AdGroup = { id: string; name: string; niche: string; keywords: Keyword[]; adText: { headlines: string[]; descriptions: string[]; callouts: string[] } };
export type StepState = { kind: "done" | "todo" | "progress" | "blocked"; note: string };

const has = (s?: string | null) => !!s && s.trim().length > 0;
const filled = (a: Answers, k: string) => (a[k] ?? []).filter(has);

/** Splits a stored segment "who — why" (or "who: why"). */
export function splitSegment(s: string): { who: string; why: string } {
  const m = s.split(/ — |: /);
  return { who: (m[0] ?? "").trim(), why: m.slice(1).join(" — ").trim() };
}

/** The 7 step states. Computed, never stored. The first todo or in-progress step is "Up next". */
export function stepStates(a: Answers, groups: AdGroup[], businessName: string): { steps: StepState[]; next: number; done: number } {
  const segs = filled(a, "segments");
  const n = segs.length;
  const msgDone = segs.filter((_, i) => has(a.messagingProblem?.[i]) && has(a.messagingSolution?.[i]) && has(a.messagingKeyMessage?.[i])).length;
  const anyMsg = ["messagingProblem", "messagingSolution", "messagingKeyMessage"].some((k) => filled(a, k).length > 0);
  const purpose = (a.purpose ?? []).slice(0, 5).filter(has).length;
  const words = groups.reduce((t, g) => t + g.keywords.filter((k) => has(k.text)).length, 0);
  const adOk = groups.some((g) => g.adText.headlines.filter(has).length >= 3 && g.adText.descriptions.filter(has).length >= 2);
  const anyAd = groups.some((g) => [...g.adText.headlines, ...g.adText.descriptions, ...g.adText.callouts].some(has));
  const S = (kind: StepState["kind"], note = ""): StepState => ({ kind, note });
  const steps = [
    has(businessName) && filled(a, "productDescription").length && filled(a, "features").length ? S("done")
      : filled(a, "productDescription").length || filled(a, "features").length || filled(a, "goal").length ? S("progress", "In progress") : S("todo"),
    n ? S("done") : S("todo"),
    !n ? S("blocked", "Needs step 2") : msgDone === n ? S("done") : anyMsg ? S("progress", `${msgDone} of ${n} groups`) : S("todo"),
    !n ? S("blocked", "Needs step 2") : filled(a, "taglines").length ? S("done") : S("todo"),
    purpose === 5 ? S("done") : purpose ? S("progress", `${purpose} of 5 answered`) : S("todo"),
    words ? S("done") : groups.length ? S("progress", `${groups.length} ${groups.length === 1 ? "group" : "groups"}, no keywords`) : S("todo"),
    !words ? S("blocked", "Needs step 6") : adOk ? S("done") : anyAd ? S("progress", "In progress") : S("todo"),
  ];
  return { steps, next: steps.findIndex((s) => s.kind === "todo" || s.kind === "progress"), done: steps.filter((s) => s.kind === "done").length };
}

export type Token = { token: string; values: string[]; format?: "text" | "lines" | "numbered"; label: string; step: number };

/** Fills [TOKENS]. Empty values are skipped; a token with nothing left stays as [TOKEN] and is reported as missing. */
export function fillPrompt(prompt: string, tokens: Token[]): { text: string; missing: { label: string; step: number }[] } {
  const missing: { label: string; step: number }[] = [];
  let text = prompt;
  for (const t of tokens) {
    const v = t.values.filter(has).map((x) => x.trim());
    if (!v.length) { missing.push({ label: t.label, step: t.step }); continue; }
    const out = t.format === "lines" ? v.join("\n") : t.format === "numbered" ? v.map((x, i) => `${i + 1}. ${x}`).join("\n") : v[0];
    text = text.split(`[${t.token}]`).join(out);
  }
  return { text, missing };
}

/** Pasted text with several lines becomes rows, without list marks, quotes or **bold**, up to `max` rows. */
export function splitPaste(text: string, max: number): string[] {
  return text.split(/\r?\n/)
    .map((l) => l.trim().replace(/^(\d+[.)]|[-•*])\s+/, "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^["“'](.*)["”']$/, "$1").trim())
    .filter(Boolean).slice(0, max);
}

/** Counter colour for one ad line: warn from 3 below the limit, bad over it. */
export const lineTone = (text: string, limit: number) => (text.length > limit ? "bad" : text.length >= limit - 3 ? "warn" : "muted");

/** "3 keywords · 4,410 searches a month · $0.99 average click". Unknown numbers are left out, never guessed. */
export function groupSummary(g: AdGroup): string {
  const k = g.keywords.filter((x) => has(x.text));
  const vols = k.map((x) => x.avgMonthlySearches).filter((x): x is number => x != null);
  const cpc = k.map((x) => x.maxCpc).filter((x): x is number => x != null);
  return [`${k.length} ${k.length === 1 ? "keyword" : "keywords"}`,
    vols.length ? `${vols.reduce((a, b) => a + b, 0).toLocaleString("en-US")} searches a month` : "",
    cpc.length ? `$${(cpc.reduce((a, b) => a + b, 0) / cpc.length).toFixed(2)} average click` : ""].filter(Boolean).join(" · ");
}

/** Callout chips from step 1 features: 25 letters or less, not used yet, title-cased, at most 6. */
export function calloutChips(features: string[], used: string[]): string[] {
  const u = used.map((x) => x.trim().toLowerCase());
  return features.filter((f) => has(f) && f.trim().length <= 25 && !u.includes(f.trim().toLowerCase()))
    .map((f) => f.trim().replace(/\b\w/g, (m) => m.toUpperCase())).slice(0, 6);
}
