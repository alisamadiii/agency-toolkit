# Business info: full export for the SEO tracker redesign

Everything the Client Hub "Business info" section does, so it can be redesigned as a page inside the SEO tracker. It is being removed from the hub (pages, endpoints, data). This file is the only record you need: every page, field, label, hint, placeholder, AI prompt, status rule and data shape is below, copied from the code as of 2026-12-19.

---

## 1. What it is

A guided, 7-step brand + Google Ads worksheet per business. The owner answers in plain words; each step that needs AI help shows a ready-made ChatGPT prompt with their saved answers already filled in. They copy the prompt, paste into ChatGPT, and paste the best lines back.

Two parts:

| Part | Steps |
|---|---|
| Part 1: Brand foundation. "Who you are, who you serve, and what you say to them." | 1 Your business · 2 Audience segments · 3 Problem, solution & key message · 4 Taglines · 5 Brand purpose |
| Part 2: Google Ads. "Turn your answers into a search campaign we can launch." | 6 Keywords · 7 Search ad text |

Every step is estimated at 10 minutes.

"Where your answers go" (overview side card):

| Use | Steps |
|---|---|
| Website copy | Steps 1–5 |
| Google Ads | Steps 1–7 |
| Newsletter emails | Steps 2–5 |

---

## 2. Data model

Two JSON blobs per business (in the hub: `agency_client.business_info` and `agency_client.ad_campaigns`, jsonb).

### 2a. Answers map: `Record<fieldKey, string[]>`

Every answer is a list of strings, even single values. Some lists are positional (index matters).

| Key | Step | Shape | Notes |
|---|---|---|---|
| `productDescription` | 1 | `[text]` | "What you sell" |
| `features` | 1 | list, 4 seeded rows | Features and benefits, one per row |
| `goal` | 1 | `[text]` | Main goal, optional |
| `segments` | 2 | list, 3 seeded rows | Each row stored as `"who — why"` (split on `" — "` or `": "`) |
| `messagingProblem` | 3 | list, index = segment index | positional |
| `messagingSolution` | 3 | list, index = segment index | positional |
| `messagingKeyMessage` | 3 | list, index = segment index | positional, 8–12 words |
| `taglines` | 4 | list, 5 seeded rows | |
| `purpose` | 5 | exactly 5 answers, positional | one per question |

Business name, phone, address, hours, website URL and logo come from the project itself (not this map). Old keys `website`, `businessPhone`, `businessAddress`, `businessHours` are legacy and dropped on save.

Save rules: values trimmed; interior empty rows kept (positional lists); trailing empties dropped; a list with no content is dropped. Limits: key ≤ 64 chars, ≤ 50 values per list, each ≤ 2000 chars.

### 2b. Keyword groups (= planned campaigns): `AdCampaign[]`

```ts
type AdCampaignKeyword = {
  text: string;               // keyword, ≤ 200
  avgMonthlySearches: string; // free text from Keyword Planner, ≤ 50
  maxCpc: string;             // free text, ≤ 50
};

type AdCampaign = {
  id: string;     // uuid
  name: string;   // group name, 1–200
  niche: string;  // ≤ 500, feeds the ad prompt
  keywords: AdCampaignKeyword[]; // ≤ 100; rows without text are dropped on save
  adText: {
    headlines: string[];    // ≤ 30 stored, UI max 15, 30 chars each
    descriptions: string[]; // ≤ 30 stored, UI max 4, 90 chars each
    callouts: string[];     // ≤ 30 stored, UI max 10, 25 chars each
  };                        // empty lines dropped on save
};
```

### 2c. Endpoints (hub tRPC, all project-scoped)

| Procedure | Does |
|---|---|
| `agency.businessInfo.get` | returns the answers map (`{}` if none) |
| `agency.businessInfo.set { businessInfo }` | replaces the WHOLE map (client sends the full merged map) |
| `agency.campaigns.list` | returns `AdCampaign[]` |
| `agency.campaigns.create { name }` | new empty group, returns it |
| `agency.campaigns.update { id, name?, niche?, keywords?, adText? }` | partial update |
| `agency.campaigns.remove { id }` | delete group |

(`agency.businessInfo.logo.get/set/remove` is the project logo, shared with Settings: not part of this export.)

---

## 3. Pages and routes

| Route | Page |
|---|---|
| `/settings/business-info` | Overview |
| `/settings/business-info/business` | Step 1 |
| `/settings/business-info/segments` | Step 2 |
| `/settings/business-info/messaging` | Step 3 |
| `/settings/business-info/taglines` | Step 4 |
| `/settings/business-info/purpose` | Step 5 |
| `/settings/business-info/keywords` | Step 6 index (list of keyword groups) |
| `/settings/business-info/keywords/[campaignId]` | Step 6 group editor |
| `/settings/business-info/search-ad` | Step 7 |

---

## 4. Overview page

**Header:** title "Business info". Description: "Seven short sections about your business. Answer them once and we use them for your website copy, your Google Ads and your emails. Each section has a ready-made AI prompt if you get stuck." Docs link.

**Progress card:**
- "{done} of 7 sections done" + "About {n} min left" (sum of minutes of steps not done)
- Progress bar
- "Next up: **{step title}** · it unlocks step 2." / "steps 3 and 4." (when the next step unlocks others)
- Primary button: "Continue setup" → next step (or "Review answers" when all done)

**Main column:** two sections, "Part 1 / Brand foundation" and "Part 2 / Google Ads" (eyebrow, title, subtitle as in §1). Each is a card of step rows:
- Left: 32px circle. Done = green with a check. Up next = coral fill with the number. Otherwise neutral tile with the number.
- Title (15px/600) + one-line description (13px dim).
- Status badge (hidden on mobile) + chevron. The up-next row has a tinted background.

Row descriptions:
1. Your business: "What you sell, your features and your main goal."
2. Audience segments: "The three groups of people who need what you sell most."
3. Problem, solution & key message: "For each group: the pain they feel, how you fix it, one headline."
4. Taglines: "One short line that says what you do and sticks."
5. Brand purpose: "Five quick questions about why you do this work."
6. Keywords: "Group the searches you want to show up for. Each group becomes one campaign."
7. Search ad text: "Headlines, descriptions and callouts for each keyword group."

**Side column:**
- Card "How each section works" (numbered):
  1. **Answer in your own words**: "Plain and specific beats polished."
  2. **Stuck? Copy the AI prompt**: "It already holds everything you saved, so ChatGPT gets the full picture."
  3. **Paste back what you like**: "Keep the best answers. You can edit them anytime."
- Soft card "Where your answers go" (table in §1).

### Status logic (computed, never stored)

Badge tones: Done = success, Up next = coral, In progress = info, others = neutral.

| Step | Done when | Otherwise |
|---|---|---|
| 1 | business name set AND `productDescription` filled AND ≥ 1 feature | "In progress" if any of name / description / features / goal; else "10 min" (unlocks 2) |
| 2 | ≥ 1 segment | "10 min" (unlocks 3, 4) |
| 3 | every segment has problem + solution + key message | "Needs step 2" if no segments; "In progress" if any messaging; else "10 min" |
| 4 | ≥ 1 tagline | "Needs step 2" if no segments; else "10 min" |
| 5 | 5 answers | "{n} of 5 answered" (in progress); else "10 min" |
| 6 | ≥ 1 keyword across all groups | "{n} group(s) · {k} keywords" if groups exist; else "10 min" (unlocks 7) |
| 7 | some group has ≥ 3 headlines AND ≥ 2 descriptions | "Needs step 6" if no keywords; "In progress" if any ad line; else "10 min" |

The first step that is "todo" or "in progress" becomes **Up next** with badge "Up next · 10 min". Blocked steps stay clickable; the step page explains what is missing.

The hub also showed "Finish your business info" as a Home To-do / attention item with the count of steps left. That goes away with the removal.

---

## 5. Step page layout (shared shell)

- Header: step pill bar (7 pills, 32px; current = ink fill with coral number, done = green check; a short divider between step 5 and 6 = part break), "Step N of 7", step title, lead paragraph. Optional header-right slot (used by step 7's keyword group picker).
- Two columns: form on the left, side cards on the right (AI helper, tips).
- Sticky footer: "Saved just now" / "Saved {n} minutes ago" with a check; buttons Back, "Save and exit" (→ overview), primary "Save and continue" (→ next step; on step 7 "Save ad text" → overview). "Saving…" while saving. Under it: "Continue to {next step title}".

---

## 6. Steps in detail

### Step 1 · Your business

**Lead:** "Describe what you sell once. Every later step, prompt and ad builds on what you write here. Your name, phone, address and hours are the ones from Settings."

Form (top to bottom):
1. Logo card (project logo upload, shared).
2. Business details card (name, phone, address, hours: project fields, shared with Settings).
3. Card with:
   - **What you sell** (textarea, 3 rows). Hint: "One or two sentences, the way you'd say it to a customer at the counter." Placeholder: "e.g. We run the Google Ads that bring in customers and build the website that turns them into booked jobs."
   - **Features and benefits** (numbered list, 4 rows seeded, "Add feature"). Sub: "One per line. Aim for 4 to 6, these become your ad callouts." Placeholder: "e.g. Newsletter platform to email your customers"
   - **Main goal** (optional, input). Hint: "What should the website and ads achieve in the next 3 months?" Placeholder: "e.g. 20 qualified leads a month from Google"

Side:
- Tip card "Specific beats clever". Too vague: "We help businesses grow online." Clear: "We run Google Ads for local service businesses and build the site that turns those clicks into booked jobs."
- "This answer is used in": The audience prompt in step 2 · Your tagline options in step 4 · Every search ad in step 7 · Templates and appointments booked from Leads (name, phone, address, hours) · Your Feedback review page (name, logo, address, phone).

No AI prompt on this step.

### Step 2 · Audience segments

**Lead:** 'Name the three groups of people who need what you sell most. Describe who they are, not a broad category: "pest control owners with 2 to 10 trucks", not "small businesses".'

Form: 3 segment cards (numbered, delete button when more than one), each:
- **Who they are** (input). Placeholder on #1: "e.g. Pest control owners in Jacksonville with 2–10 trucks"; others: "Who is this group?"
- **Why they're a strong match** (textarea, 3 rows). Placeholder: "What do they need that you're especially good at?"
- Button "Add another segment".

Side:
- AI helper with prompt **A. Identify 3 audience segments**. Title "Not sure? Let ChatGPT draft them." Note "This prompt already includes your answers from step 1." Last guide line "Bring the best three back here".
- Verify card with prompt **B. Verify segments with competitor data**. Title "Then: check them against competitors". Note "A second prompt confirms real brands target these groups." Locked (soft card + lock icon, "Unlocks once you add a segment.") until a segment exists; then Copy prompt + Show/Hide prompt. Last guide line "Keep the segments that get validated".
- Locked note "Then: check them against competitors": "Once your segments are in, the next prompt compares them with what competitors target."

### Step 3 · Problem, solution & key message

**Lead:** "For each audience segment: the pain they feel, how you fix it, and one headline-ready message."

Form: one card per saved segment (min 3), titled with the segment's "who" (fallback "Segment N"):
- **Problem** (textarea, 2 rows). Hint: "The key pain point this segment experiences."
- **Solution** (textarea, 2 rows). Hint: "How your product solves it, naming features."
- **Key message** (input). Hint: "8 to 12 words, headline-ready." Live word counter under it, red above 12.

Side: AI helper with prompt **C. Problems, solutions & key messages**. Title "Let ChatGPT write the first draft." Note "This prompt already includes your audience segments." Last line "Paste the best lines back here".

### Step 4 · Taglines

**Lead:** "One short line that says what you do and sticks. Generate ten options, keep the few you like."

Form: numbered list, 5 rows seeded, "Add tagline". Placeholder "e.g. Fast, friendly, done right."

Side: AI helper with prompt **D. 10 tagline options**. Title "Get 10 options in one go." Note "This prompt includes your business name, product and audience." Last line "Keep the ones that sound like you".

### Step 5 · Brand purpose

**Lead:** "Five quick questions about why you do this work. Answer in your own words, there are no wrong answers."

Form: five textareas (2 rows), saved by position:
1. **Why do you do what you do?** "The reason behind the business, beyond money."
2. **Who do you want to help?** "The people you most want as customers."
3. **What can you help with?** "The problems you actually solve for them."
4. **Would your audience like that?** "Be honest: does your answer above match what they want?"
5. **What does your audience actually like?** "What they praise, ask for, and come back for."

Side: Tip card "Honest beats impressive". Too vague: "We're passionate about excellence and innovation." Clear: "I watched good local businesses lose jobs to worse ones with better marketing. I fix that."

No AI prompt.

### Step 6 · Keywords

**Lead:** "Group the searches you want to show up for. Each group becomes one campaign, with its keywords, average monthly searches and max CPC from Keyword Planner."

**Index page:** card "Keyword groups" with "Add keyword group" button. Rows: group name + summary "{n} keywords · {sum} monthly searches · ${avg} avg max CPC · {niche}" (sum/avg only when every value parses as a number). Empty state: "No keyword groups yet" / 'Add one for each campaign you are planning, like "Online courses". Each group becomes one campaign.'

New group dialog: title "New keyword group", field **Group name** (hint "One group = one campaign.", placeholder "e.g. Online courses"), Enter submits, button "Create" / "Creating…". Opens the group editor after creating.

**Group editor:**
- Back link "All keyword groups".
- **Group name** (hint "One group = one campaign, e.g. Online courses.")
- **Niche** (hint "The market this group competes in; it feeds the ad prompt.", placeholder "e.g. Websites for local service businesses")
- Keyword table, columns Keyword / Avg. monthly searches / Max CPC / remove. Placeholders "e.g. best online marketing courses", "e.g. 50", "e.g. 2.77". "Add keyword".
- "Delete group" (danger) → confirm 'Delete "{name}"?' / "The group and all its keywords are deleted. This can't be undone."

Side:
- "Reading the numbers": "Avg. monthly searches tells you how many people look for this each month; max CPC is roughly what one click costs. High searches and a CPC you can afford make a keyword worth bidding on."
- "Where do the numbers come from?": "Google's Keyword Planner (free, inside Google Ads) shows the average monthly searches and a top-of-page bid for every keyword. Copy them in here so we can size each campaign before spending a dollar." Link "Open Keyword Planner" → https://ads.google.com/aw/keywordplanner/home

No AI prompt (numbers come from Keyword Planner). Good fit for the SEO tracker to fill these from real keyword data instead.

### Step 7 · Search ad text

**Lead:** "Write the headlines, descriptions and callouts for one keyword group at a time. Google mixes them, so each line has to work on its own."

Header right: **Keyword group** select, options "{name} · {n} keywords". Remembers the last group per device. Without groups: "No keyword groups yet. Add one on the Keywords step first; the prompt and the ad text are saved per group."

Three cards, each with "{filled} of {max} · min {min} · {limit} chars each" and a live char counter per line (orange at limit-3, red over):

| Card | Max | Min | Chars | Seeded rows | Placeholders |
|---|---|---|---|---|---|
| Headlines | 15 | 3 | 30 | 4 | "Headline 1..3", "Headline 4 (optional)" |
| Descriptions (textareas) | 4 | 2 | 90 | 2 | "Description 1: what you do and why it's worth the click", "Description 2: proof, offer or next step" |
| Callouts | 10 | none | 25 | 0 | "Callout N" |

- Callouts card text: "Short extras shown under your ad. Pulled from your features in step 1, edit freely." Suggestion chips (dashed, "+ {Feature}") from step 1 features that are ≤ 25 chars and not used yet (title-cased, max 6), plus "Write your own".
- Each line: hover shows Copy line + Remove line.
- Pasting multi-line text into a line splits it into rows and strips AI decorations ("1. ", "- ", "• ", surrounding quotes, `**bold**`), capped at the card's max.
- "Add headline" / "Add description".

Side:
- **Live preview** ("Mobile search"): avatar letter + "Sponsored" + domain (from the website URL, else "yourwebsite.com"), headlines 1–3 joined with " | " in link blue (empty = faint "Headline N"), description 1 (empty = "Your first description shows here. Write at least two so Google can rotate them."). Caption: "Google picks which lines to show. This is one possible mix."
- AI helper with prompt **E. Search ad text**. Title "Draft every line at full length". Note "The prompt is strongest with every answer filled in:". Last line "Paste the lines you keep back here". Its "Keywords in this group" / "Niche" missing links go to that group's editor.

---

## 7. The AI helper card (shared component)

- Label "AI helper" with a sparkle icon (coral).
- Title + one-line note (per prompt, above).
- If any filled token is still empty: warning box "Fill these in first for a better prompt", a row per missing answer with its label and a link "Add in step N".
- The prompt text with saved answers already substituted (missing tokens stay as `[TOKEN]`), clamped to 6 lines, toggle "Show full prompt" / "Show less".
- Buttons: "Copy prompt" (dark; "Copied" for ~2 s) and "Open ChatGPT" (outline, → https://chatgpt.com).
- Mini guide: 1. Copy the prompt · 2. Paste it into ChatGPT · 3. {last line}.

### Token fill rules

| Format | Result |
|---|---|
| `text` (default) | first value only |
| `lines` | values joined with newlines |
| `numbered` | `1. value` per line |

Empty values are skipped. A token with no value stays `[TOKEN]` and shows in the missing list.

---

## 8. The AI prompts (verbatim)

Source: Digital Marketing Guide course prompts. `[TOKENS]` are filled from saved answers as listed under each prompt.

### A. Identify 3 audience segments (step 2)

| Token | From | Label | Format |
|---|---|---|---|
| `[PRODUCT DESCRIPTION]` | `productDescription` (step 1) | What you sell | text |
| `[FEATURES]` | `features` (step 1) | Features | lines |

```
You are assisting in developing a targeted digital marketing strategy. Your task is to analyze the product below and identify audience segments based on real-world use cases.

Follow these steps carefully:
1. Read the product description and list of features.
2. Based on these, generate 3 specific audience segments. Each segment should represent a distinct type of user who would logically want or benefit from this product (Examples: Parents, Remote Workers, Pet Owners). Avoid vague or combined segment names.
3. For each segment, briefly explain why they are a strong match. Focus on their context, behavior, or needs, not demographics.

INPUT:
My Product Description:
[PRODUCT DESCRIPTION]

My Features:
[FEATURES]

Output Format:
Please return results in the following format (no extra commentary):

**Audience Segment:**
**Why:**
```

### B. Verify segments with competitor data (step 2)

| Token | From | Label | Format |
|---|---|---|---|
| `[SEGMENTS]` | `segments` (step 2) | Audience segments | numbered |

```
Objective: Determine if a specific audience segment is clearly and intentionally targeted by brands offering similar products to mine.

Audience segments to validate:
[SEGMENTS]

Instructions: You are a brand positioning analyst. Your task is to validate whether the audience segment listed above is being clearly and directly targeted by real competitors, one at a time. To qualify:
1. Find at least 3-5 competitors that sell similar products.
2. Only include a competitor if the segment is explicitly mentioned in:
   - Product title, H1 or H2 headline, Product category, Product description, SEO title or meta description
   - URL path (e.g. /for-dog-owners/, /gear-for-hikers/)
3. Skip vague or generic mentions. The targeting must be purposeful and unmistakable.

Output Format (per competitor):
- Brand: [Name of the brand or website]
- Link: [Direct link to product or category page]
- Exact Segment Mention: "..." (copy-paste the explicit phrase)
- Location of Mention: [e.g. product title, H1, URL, etc.]
- Segment Validity Score (0-10): [Rate how directly this targets the audience segment]
- Reasoning: [Briefly explain how clearly this product speaks to the segment, and why it's a strong or weak example]

Final Analysis (After All Examples): Summarize whether the segment is clearly validated based on the strength and number of examples. Conclude with one of the following:
- Validated: There's strong evidence this audience is being directly targeted.
- Partially Validated: Some evidence exists, but targeting is weak or inconsistent.
- Not Validated: Very little or no direct evidence of targeted messaging.

Wait for user approval before moving on to the next segment with the following:
Awaiting Your Input:
- Approve
- Revise
- Reject
```

### C. Problems, solutions & key messages (step 3)

| Token | From | Label | Format |
|---|---|---|---|
| `[SEGMENTS]` | `segments` (step 2) | Audience segments | numbered |

```
Task:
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
- The message should feel like it could be a headline or ad copy.

Output Format (repeat this for each audience):

**[Audience Segment Name]**
Problem: [One sentence]
Solution: [One sentence]
Key Message: [Short marketing message – 8-12 words]
```

### D. 10 tagline options (step 4)

| Token | From | Label | Format |
|---|---|---|---|
| `[WEBSITE]` | business name | Business name | text |
| `[PRODUCT]` | `productDescription` (step 1) | What you sell | text |
| `[AUDIENCE SEGMENTS]` | `segments` (step 2) | Audience segments | lines |

```
Write 10 taglines for my website called [WEBSITE], that sells [PRODUCT] to [AUDIENCE SEGMENTS].
```

### E. Search ad text (step 7, per keyword group)

| Token | From | Label | Format |
|---|---|---|---|
| `[KEYWORDS]` | selected group's keywords (step 6) | Keywords in this group | lines |
| `[DESCRIPTION]` | `productDescription` (step 1) | What you sell | text |
| `[NICHE]` | selected group's niche (step 6) | Niche for this group | text |
| `[TARGET AUDIENCE]` | `segments` (step 2) | Audience segments | lines |
| `[FEATURES & BENEFITS]` | `features` (step 1) | Features | lines |

```
Create a complete set of Google Ads components for a search campaign designed to generate leads. Make sure each component uses the maximum characters allowed to optimize effectiveness and the highest possible conversion rate. Here's the info I want you to use:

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

Generate 4 Callouts: Each up to 25 characters, focusing on additional benefits like "Free Shipping", "24/7 Customer Support", etc based on the data I've given you.
```

### Dependency map

```
Step 1 (what you sell, features, name) ──► Prompt A ──► Step 2 segments
Step 2 segments ──► Prompt B (verify), Prompt C ──► Step 3, Prompt D ──► Step 4
Step 6 keyword group (keywords, niche) + steps 1, 2 ──► Prompt E ──► Step 7 ad text
Step 5 purpose: standalone, no prompt
```

---

## 9. Notes for the redesign in the SEO tracker

- The SEO tracker is a different product: it can call an AI model directly instead of copy → ChatGPT → paste back. The prompts above still define the inputs and output formats; keep the "paste back / edit freely" step so the owner picks what to keep.
- Step 6 numbers were typed by hand from Keyword Planner. The tracker can fill avg monthly searches / CPC from its own keyword data.
- Every number on screen must be real; unknown = "—".
- Copy voice: plain, specific, short. Tips use a "Too vague / Clear" pair.

---

## 10. Hub code being removed (for the cleanup pass)

- Pages: `apps/hub/app/(main)/(workspace)/(project)/settings/business-info/**`
- Components: `apps/hub/components/agency/business-info-config.ts`, `apps/hub/components/agency/business-info/*`, `apps/hub/components/agency/campaigns-page.tsx`, `apps/hub/components/ds/business-info/*`
- Nav / references: `BUSINESS_INFO_NAV` in `apps/hub/lib/apps.ts`, settings tabs, `hooks/use-attention.ts` + `components/project/home/use-home-alerts.ts` ("Finish your business info"), tests (`paths.test.ts`, `apps.test.ts`, `alerts-shared.test.ts`)
- Router: `agency.businessInfo.get/set`, `agency.campaigns.*` in `packages/trpc/src/routers/agency.ts` (keep `businessInfo.logo`, move it)
- AI chat: `packages/trpc/src/lib/ai-chat/knowledge.ts` reads `businessInfo` into the `<business_info>` block (name/phone/address/hours come from `hub_project` and stay)
- DB: `agency_client.business_info`, `agency_client.ad_campaigns` columns (migration to drop)
- Docs: `apps/alisamadii-astro-project/src/content/docs/client-hub/settings.md#business-info`, system map entry
