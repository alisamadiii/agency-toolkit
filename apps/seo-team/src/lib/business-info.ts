/**
 * The Business tab's words, limits, prompts and save rules. Source of truth: handoff/build/business-info-export.md
 * (the Client Hub export) and the redesign in handoff/design/DESIGN_SPEC.md section 8c. The step status and prompt
 * filling live in ./business.ts (the reference code).
 */
import { fillPrompt, splitSegment, type AdGroup, type Answers, type Token } from "./business";

export const BSTEPS = [
  { n: 1, part: "Brand", title: "Your business", lead: "Describe what they sell once. Every later step, draft and ad builds on it. Name, phone, address and hours come from the business details on Local SEO.", used: "Every draft and every ad" },
  { n: 2, part: "Brand", title: "Audience groups", lead: "The three groups of people who need this most. Name who they are, not a broad category: “rideshare drivers who can’t lose a day”, not “drivers”.", used: "Website copy, ads and emails" },
  { n: 3, part: "Brand", title: "Problem and message", lead: "For each group: the pain they feel, how the business fixes it, and one line ready for a headline.", used: "Website headlines and ads" },
  { n: 4, part: "Brand", title: "Taglines", lead: "One short line that says what they do and sticks. Claude writes ten, you keep the few that sound like them.", used: "Website hero and emails" },
  { n: 5, part: "Brand", title: "Why they do it", lead: "Five quick questions about why the owner does this work. Their own words, no wrong answers.", used: "The About page" },
  { n: 6, part: "Google Ads", title: "Keywords", lead: "Group the searches they should show up for. Each group becomes one campaign. Atlas fills in the monthly searches and click cost.", used: "Google Ads campaigns" },
  { n: 7, part: "Google Ads", title: "Ad text", lead: "Headlines, descriptions and callouts for one keyword group at a time. Google mixes them, so each line has to work on its own.", used: "Google Ads" },
] as const;

/** "it unlocks step 2." after "Next up: …", by the index of the next step. */
export const UNLOCKS: Record<number, string> = { 0: "step 2", 1: "steps 3 and 4", 5: "step 7" };

export const PURPOSE_Q = [
  ["Why do they do what they do?", "The reason behind the business, beyond money."],
  ["Who do they want to help?", "The people they most want as customers."],
  ["What can they help with?", "The problems they actually solve."],
  ["Would their customers like that?", "Be honest: does the answer above match what customers want?"],
  ["What do their customers actually like?", "What they praise, ask for and come back for."],
] as const;

export const TIPS: Record<number, { head: string; vague: string; clear: string }> = {
  1: { head: "Specific beats clever", vague: "We fix cars.", clear: "We fix brakes and check engine lights on the Westside, with the price before we start." },
  2: { head: "Who, not what", vague: "Small businesses", clear: "Rideshare drivers who can’t lose a day" },
  5: { head: "Honest beats impressive", vague: "We’re passionate about excellence.", clear: "I watched good shops lose jobs to worse ones with better marketing. I fix that." },
};

/** Ad text cards: how many lines, the least Google needs, and letters per line (export section 6, step 7). */
export const AD_LIM = {
  headlines: { max: 15, min: 3, chars: 30, title: "Headlines", one: "headline", seed: 3 },
  descriptions: { max: 4, min: 2, chars: 90, title: "Descriptions", one: "description", seed: 2 },
  callouts: { max: 10, min: 0, chars: 25, title: "Callouts", one: "callout", seed: 0 },
} as const;
export type AdPart = keyof typeof AD_LIM;

export const MINUTES_PER_STEP = 10;

// ---------- Claude drafts ----------

/** Which prompt each button runs, its answer format, and what the page does with the answer. */
export const DRAFTS = {
  segments: { step: 2, schema: "business-segments.json", button: "Draft 3 groups with Claude", title: "Claude drafted 3 groups", note: "From what they sell and their features. Keep what fits, then edit.",
    stages: ["Reading what they sell…", "Thinking about who needs it most…", "Writing the groups…"], shapes: 3 },
  verify: { step: 2, schema: "business-verify.json", button: "Check them against competitors", title: "Checked against competitors", note: "Claude looked for real shops that clearly speak to each group.",
    stages: ["Reading the groups…", "Looking for real shops…", "Weighing what it found…"], shapes: 3 },
  messages: { step: 3, schema: "business-messages.json", button: "Fill empty lines with Claude", title: "Claude filled the empty lines", note: "One problem, fix and headline for each group. Change anything.",
    stages: ["Reading the groups…", "Finding each group’s problem…", "Writing the messages…"], shapes: 3 },
  taglines: { step: 4, schema: "business-taglines.json", button: "Write 10 taglines with Claude", title: "Claude wrote 10 taglines", note: "Using their name, what they sell and their groups. Keep the ones that sound like them.",
    stages: ["Reading the name and groups…", "Trying different angles…", "Picking the best lines…"], shapes: 4 },
  ad: { step: 7, schema: "business-ad.json", button: "Write this ad with Claude", title: "Claude filled the empty lines", note: "At full length, using this group’s keywords. Edit anything.",
    stages: ["Reading the keywords…", "Writing the headlines…", "Writing the descriptions…"], shapes: 3 },
} as const;
export type DraftKind = keyof typeof DRAFTS;

/**
 * The five prompts from the export (section 8), word for word, with their own "Output format" lines taken out:
 * the answer format is the JSON schema instead (handoff/build/prompts/business.md).
 */
export const PROMPTS: Record<DraftKind, string> = {
  segments: `You are assisting in developing a targeted digital marketing strategy. Your task is to analyze the product below and identify audience segments based on real-world use cases.

Follow these steps carefully:
1. Read the product description and list of features.
2. Based on these, generate 3 specific audience segments. Each segment should represent a distinct type of user who would logically want or benefit from this product (Examples: Parents, Remote Workers, Pet Owners). Avoid vague or combined segment names.
3. For each segment, briefly explain why they are a strong match. Focus on their context, behavior, or needs, not demographics.

INPUT:
My Product Description:
[PRODUCT DESCRIPTION]

My Features:
[FEATURES]`,
  verify: `Objective: Determine if a specific audience segment is clearly and intentionally targeted by brands offering similar products to mine.

Audience segments to validate:
[SEGMENTS]

Instructions: You are a brand positioning analyst. Your task is to validate whether the audience segment listed above is being clearly and directly targeted by real competitors, one at a time. To qualify:
1. Find at least 3-5 competitors that sell similar products.
2. Only include a competitor if the segment is explicitly mentioned in:
   - Product title, H1 or H2 headline, Product category, Product description, SEO title or meta description
   - URL path (e.g. /for-dog-owners/, /gear-for-hikers/)
3. Skip vague or generic mentions. The targeting must be purposeful and unmistakable.

Final Analysis (After All Examples): Summarize whether the segment is clearly validated based on the strength and number of examples. Conclude with one of the following:
- Validated: There's strong evidence this audience is being directly targeted.
- Partially Validated: Some evidence exists, but targeting is weak or inconsistent.
- Not Validated: Very little or no direct evidence of targeted messaging.`,
  messages: `Task:
Now that you have identified three audience segments, your next step is to create targeted marketing messages that resonate deeply with each group.

My audience segments:
[SEGMENTS]

Instructions:
For each audience segment, complete the following:
- Problem – Identify the key pain point or challenge this group commonly experiences — something your product is designed to solve.
- Solution – Explain clearly how your product addresses that problem, referencing specific features or benefits.
- Key Message – Craft a short, impactful marketing message (max 12 words) that communicates the solution in a way that speaks directly to the segment's need.
- Focus on clarity, not cleverness.
- Avoid technical jargon.
- The message should feel like it could be a headline or ad copy.`,
  taglines: `Write 10 taglines for my website called [WEBSITE], that sells [PRODUCT] to [AUDIENCE SEGMENTS].`,
  ad: `Create a complete set of Google Ads components for a search campaign designed to generate leads. Make sure each component uses the maximum characters allowed to optimize effectiveness and the highest possible conversion rate. Here's the info I want you to use:

Keywords:
[KEYWORDS]

Product or Service Description:
[DESCRIPTION]

Niche:
[NICHE]

Target Audience:
[TARGET AUDIENCE]

Features & Benefits:
[FEATURES & BENEFITS]

Here's what I want you to do:
Generate 7 Headlines: Each up to 30 characters, capturing different aspects like the offer, CTA, and unique features. Make sure you include the keywords.

Generate 4 Descriptions: Each up to 90 characters, detailed and engaging, highlighting the offer, benefits, and why it's a must-have.

Generate 4 Callouts: Each up to 25 characters, focusing on additional benefits like "Free Shipping", "24/7 Customer Support", etc based on the data I've given you.`,
};

/** The tokens for one prompt, filled from saved answers (export section 8 token tables). */
export function tokensFor(kind: DraftKind, a: Answers, businessName: string, group?: AdGroup | null): Token[] {
  const what = { values: a.productDescription ?? [], label: "What they sell", step: 1 };
  const features = { values: a.features ?? [], label: "Features", step: 1 };
  const segs = { values: (a.segments ?? []).filter((s) => s.trim()), label: "Audience groups", step: 2 };
  switch (kind) {
    case "segments": return [{ token: "PRODUCT DESCRIPTION", ...what }, { token: "FEATURES", format: "lines", ...features }];
    case "verify": return [{ token: "SEGMENTS", format: "numbered", ...segs }];
    case "messages": return [{ token: "SEGMENTS", format: "numbered", ...segs }];
    case "taglines": return [{ token: "WEBSITE", values: [businessName], label: "Business name", step: 1 }, { token: "PRODUCT", ...what }, { token: "AUDIENCE SEGMENTS", format: "lines", ...segs }];
    case "ad": return [
      { token: "KEYWORDS", format: "lines", values: (group?.keywords ?? []).map((k) => k.text), label: "Keywords in this group", step: 6 },
      { token: "DESCRIPTION", ...what },
      { token: "NICHE", values: group?.niche ? [group.niche] : [], label: "Niche for this group", step: 6 },
      { token: "TARGET AUDIENCE", format: "lines", ...segs },
      { token: "FEATURES & BENEFITS", format: "lines", ...features },
    ];
  }
}

export const promptFor = (kind: DraftKind, a: Answers, businessName: string, group?: AdGroup | null) =>
  fillPrompt(PROMPTS[kind], tokensFor(kind, a, businessName, group));

/** A line over the letter limit is cut at a word, never sent on. */
export function cutToWord(text: string, limit: number): string {
  const t = text.trim();
  if (t.length <= limit) return t;
  const cut = t.slice(0, limit + 1);
  const at = cut.lastIndexOf(" ");
  return (at > limit * 0.5 ? cut.slice(0, at) : t.slice(0, limit)).replace(/[\s,;:–—-]+$/, "");
}

// ---------- Save rules (export section 2) ----------

const LEGACY = new Set(["website", "businessPhone", "businessAddress", "businessHours"]);

/** Trimmed; inner blanks kept (positional lists); trailing blanks and empty lists dropped; limits applied. */
export function cleanAnswers(input: Record<string, unknown>): Answers {
  const out: Answers = {};
  for (const [key, raw] of Object.entries(input)) {
    if (LEGACY.has(key) || key.length > 64 || !Array.isArray(raw)) continue;
    const list = raw.slice(0, 50).map((v) => String(v ?? "").trim().slice(0, 2000));
    while (list.length && !list[list.length - 1]) list.pop();
    if (list.length) out[key] = list;
  }
  return out;
}

/** Keyword Planner text such as "50", "1,300" or "$2.77" becomes a number. Anything else is unknown: null. */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const t = String(v ?? "").trim().replace(/^\$/, "");
  return /^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(t) ? Number(t.replace(/,/g, "")) : null;
}

export function cleanGroup(g: { name?: unknown; niche?: unknown; keywords?: unknown; adText?: unknown }) {
  const lines = (x: unknown, max: number) => (Array.isArray(x) ? x : []).map((v) => String(v ?? "").trim()).filter(Boolean).slice(0, max).map((v) => v.slice(0, 200));
  const ad = (g.adText ?? {}) as Record<string, unknown>;
  return {
    name: String(g.name ?? "").trim().slice(0, 200) || "New group",
    niche: String(g.niche ?? "").trim().slice(0, 500),
    keywords: (Array.isArray(g.keywords) ? g.keywords : []).slice(0, 100).map((k) => {
      const r = (k ?? {}) as Record<string, unknown>;
      return { text: String(r.text ?? "").trim().slice(0, 200), avgMonthlySearches: toNumber(r.avgMonthlySearches), maxCpc: toNumber(r.maxCpc) };
    }).filter((k) => k.text),
    adText: { headlines: lines(ad.headlines, 30), descriptions: lines(ad.descriptions, 30), callouts: lines(ad.callouts, 30) },
  };
}

// ---------- Audience groups ----------

export type Segment = { who: string; why: string };
/** Stored as "who — why" (the Client Hub shape). */
export const joinSegment = (s: Segment) => (s.why.trim() ? `${s.who.trim()} — ${s.why.trim()}` : s.who.trim());
export const segmentsOf = (a: Answers): Segment[] => (a.segments ?? []).map(splitSegment);

// ---------- Moving from Client Hub, once ----------

type HubCampaign = { id?: unknown; name?: unknown; niche?: unknown; keywords?: unknown; adText?: unknown };

/**
 * One Client Hub row (agency_client.business_info and ad_campaigns) in this app's shapes. Segments are normalized
 * through splitSegment, Keyword Planner text becomes numbers or null. Safe to run twice: groups keep their hub id.
 */
export function fromHub(businessInfo: unknown, adCampaigns: unknown): { answers: Answers; groups: (ReturnType<typeof cleanGroup> & { id: string | null; position: number })[] } {
  const answers = cleanAnswers((businessInfo ?? {}) as Record<string, unknown>);
  if (answers.segments) answers.segments = answers.segments.map((s) => (s ? joinSegment(splitSegment(s)) : s));
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const groups = (Array.isArray(adCampaigns) ? adCampaigns : []).map((c: HubCampaign, i) => ({
    id: typeof c?.id === "string" && uuid.test(c.id) ? c.id : null, position: i, ...cleanGroup(c ?? {}),
  }));
  return { answers, groups };
}

/**
 * Why a Claude draft failed, in words the owner can act on. The raw error is never shown:
 * a setup problem names the fix, anything else is a plain "try again".
 */
export function draftProblem(error: string | null): string {
  const e = error ?? "";
  if (/ANTHROPIC_API_KEY is missing|\b401\b|authentication/i.test(e)) return "Claude is not connected. Add ANTHROPIC_API_KEY to the worker, then try again.";
  if (/rate limit|quota|credit/i.test(e)) return "Claude's limit is reached for now. Try again later.";
  if (/did not match|no usable answer/i.test(e)) return "The answer did not fit. Nothing was saved.";
  return "Something went wrong on the way. Nothing was saved.";
}

/**
 * Where a running Claude draft is, from how long it has run. Claude does not report progress, so this is paced on
 * the usual 10 to 20 seconds: three steps, and a bar that slows down and never reaches the end by itself.
 */
export function draftStage(ms: number): { stage: 0 | 1 | 2; percent: number } {
  const t = Math.max(0, ms) / 1000;
  return { stage: t < 4 ? 0 : t < 11 ? 1 : 2, percent: Math.round(Math.min(92, 100 * (1 - Math.exp(-t / 12)))) };
}
