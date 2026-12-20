# Design spec

The source of truth for how the app looks and behaves. Sizes are px. Colors are names from `theme.css` (`--card`, `--accent` and so on). Pictures are in `screens/`: `desktop-*` and `phone-*` are the light theme, `dark-*` and `phone-16` the dark one.

The style is a calm, dense work tool, like Linear or Attio: white cards with hairline borders, 14px text, small line icons, and coral used sparingly. It must never look playful.

## 1. Common misses

1. **No emoji, no big icons.** Icons are 16, line only, from `Icon`. Clients show their own logo, or only the name.
2. **One sidebar.** Clients live in the sidebar. The team is tabs on a client, not a second bar.
3. **Coral is rare.** The primary button, the selected tab line, the chart line, the progress ring, the Drafts count. Nothing else.
4. **Text on coral is dark ink** (`--on-accent`, #221F1C), never white: white on coral fails contrast.
5. **One coral button per view.** In "Do these first", only the first Approve is coral; the rest are outlined.
6. **The chart morphs.** It does not redraw, fade or grow from zero.
7. **Average position is upside down.** 1 is at the top, and a lower number is green.
8. **The map has no streets.** Two distance rings, a faint cross and 25 dots.
9. **Cards: 1px `--line` border, radius 10, no heavy shadow.** Light gets a 1px soft shadow, dark gets none.
10. **"Not tracked" is not 0.** See section 10.
11. **Both themes.** Every screen works in light and dark. Never hard-code a color.

## 2. Layout

| Part | Value |
|---|---|
| Sidebar | 236 wide, `--sidebar`, 1px right border, padding 12 10, sticky full height |
| Sidebar top | coral mark 26 (radius 7) with a dark trend line, "SEO Team" 14/600, "Ali Samadi Agency" 12 muted, theme button 30 on the right (moon in light, sun in dark) |
| Search | 32 high, radius 8, `--card`, filters the client list as you type. "No client matches." when empty |
| Nav item | 32 high, radius 7, icon 16 + label 13.5/500, gap 9. Open: `--selected`. Drafts shows a coral count |
| Clients | label "Clients" 11.5/600 muted. Each row: logo 18 (or empty space), name, status dot 7 on the right (red, amber, green). Then "+ Add client" |
| Sidebar foot | "Checked today at 7:00 AM · Google data to Dec 14", 12 muted, line above |
| Top bar | 52 high, sticky, blurred `--page`, line below. Left: breadcrumb "Clients / Riverside Auto / Rankings". Right: context text and the range control |
| Content | up to 1240 wide, padding 24 28 56, 20 between blocks |
| Client header | logo 40 (radius 9, border), name 20/600, status pill, "riversideauto.example · Search Console and Analytics connected". Right: "See local rankings" on Overview and Local SEO |
| Tabs | Overview, Searches, Visitors, Rankings, Local SEO, Writing, Website. 40 high, icon 16, 13.5/500, 22 apart, coral 2px line under the open one |
| Summary | card with a 28 coral-tinted icon square, "Atlas · Local rankings" 12 muted, then the sentence at 14.5 |
| Card | `--card`, 1px `--line`, radius 10. Header 48 min with a 14/600 title and an optional 12 muted note on the right |
| Number row | one card split into equal cells with 1px dividers: label 12.5 muted, number 24/600 tabular, change 12.5 colored |

**Team names.** The agents stay, but small: tab names say what the page is, and the summary line and "Found by Scout" say who did it. Tab, agent: Overview (Sunny), Searches (Scout), Visitors (Pulse), Rankings (Atlas), Local SEO, Writing (Penny), Website (Fixer).

**Phone, 760 and under.** The sidebar becomes a header: brand row, then the nav and the clients as two rows that scroll sideways. Search, section labels and the foot hide. The breadcrumb hides and the range control sits on the right. Padding 16. Number rows become 2 by 2. Approve and Not now share the width. Tables drop their extra columns. The page itself must never scroll sideways.

## 3. Motion

| What | From, to | Time and curve |
|---|---|---|
| Hover | background or color | 120 ms ease-out |
| Sheet opens | y 8, scale 0.985, opacity 0, to rest | 200 ms, `ease-brand` |
| Sheet closes | gone at once | 0 |
| Switch | knob moves 14 | 160 ms, `ease-brand` |
| Chart, new data with the same number of points | each point moves from where it is on screen now | critically damped spring, response 0.36 s |
| Chart, different number of points | jump | 0 |
| Map dot changes rank | background and text color | 220 ms ease-out |
| Tab or page change | none | 0 |

No press scaling, no bounce, no count-up numbers, no fade-in on scroll. The one exception is the Keep → Kept pop in 8d. With reduced motion on, everything happens at once.

## 4. Parts used everywhere

- **Inputs** (text, textarea, select): `--field` fill (a very light warm gray, `#fafaf9` light / `#1f1e1d` dark) with a 1px `--line-strong` border, radius 7. Never plain white on a white card. Hover: a slightly darker border. Focus: the fill turns to `--card`, the border turns coral, plus a 3px coral ring at 22%, no extra outline. 120ms, off with reduced motion. The client search box in the sidebar stays white because the sidebar is already gray.

**Buttons.** 32 high, radius 7, 13/500. Primary: `--accent` fill, `--on-accent` text, 600. Secondary: `--card` with a `--line-strong` border. Quiet: no border, muted text. Links: `--accent-text`, 13/500.

**Pill.** 22 high, 12/500, a 6 dot in the same color, background is the color at 11%.

**Suggestion row.** Pill (Fix now red, Quick win amber, When you have time muted), "Riverside Auto. Found by Scout" with the agent's icon 14, title 14/600, why 13 `--text-soft`, an optional "Now: … → New: …" line. Right: **Not now** (quiet) and **Approve**. After: "✓ Preparing a draft" or "Skipped", with Undo. Header note: "Approving only prepares a draft".

**Chart card.** The number row on top: each cell is a button, and the open one has a 2px coral line at the bottom. Below: the readout ("Dec 10: 7, was 9"), the legend (solid coral "This period", dashed grey "Period before"), the chart 240 high. Use `LineChart`.

**Tables.** Real `<table>`, 13px, header 12/500 muted, rows 10 16 padding, 1px lines, a faint hover. Numbers right-aligned, tabular, with the change under them at 12.

**Segmented control.** Track `--selected`, radius 8, padding 2. Buttons 26 high, 12.5/500. Open one: `--card` with a hairline shadow.

**Logo.** Use `ClientLogo`. In lists, keep the empty space so names line up.

## 5. Pages for all clients

**Sign in** (`desktop-07`). A 380 wide card on `--page`: the coral mark 36, "Sign in to SEO Team", one line, a password field, a full-width primary button. Wrong password: "That password is not right. Try again." under the field.

**Dashboard** (`desktop-01`, `dark-01`). In this order:
1. "Good morning, Ali" (afternoon after 12, evening after 18).
2. Sunny's summary card.
3. Number row: Google clicks, Visitors, Calls and forms, Waiting for your OK.
4. **Do these first:** all clients' suggestions by priority, five, then "Show 4 more". When empty, one line: "✓ All clear. Nothing to approve here."
5. **Clients** table, with "+ Add client" in the header. The name (logo, name, status) opens the client.
6. **This month** grid (section 5b).

**Add a client** (`desktop-02`). A 520 wide sheet, radius 12, over a 45% dark cover. Websites in the Google account as options (logo 24, name, address); the picked one gets a coral border and tint. Two dropdowns side by side, Search Console and Analytics. The note under them:

| Case | Text | Color |
|---|---|---|
| Both, whole domain | ✓ Both are connected. | good |
| `https://` property | ! This covers one address only, with or without www. A whole domain property never misses visitors. | warn |
| No Analytics | ! Without Analytics, Pulse has no visitor numbers for this client. | warn |
| No Search Console | ! Without Search Console, Scout has no search numbers for this client. | warn |
| Neither | ! Choose at least one so the team has something to read. Add client does nothing yet | warn |
| None left | Every website in your Google account is already added. | muted |

Escape and Cancel close it. Focus goes in on open and back to the button on close.

**New client** (`desktop-03`). "Getting ready" card: Logo, Search Console, Analytics, Local rankings, each with a 28 icon square and its state.

**Drafts** (`desktop-04`, `desktop-05`). A list card on the left (340 wide; rows with a 28 icon square, title, kind and client), the open draft on the right with a coral bar on the left of its row.
- Fixes and titles: two Google result previews side by side, "On Google now" and "After you publish" (coral border and a soft coral ring).
- Blog posts: the whole post, a dashed photo slot, and questions for the client in `warn`.
- Buttons under a line: **Publish to website** (primary), **Ask for a change**, **Discard** (quiet). Then the states: Publishing, "✓ Published to the website", "Being changed", "Discarded", failed with the reason and Try again.
- No connected repo: the primary button reads **Copy the change**, then "Mark as done".

**Settings** (`desktop-06`). Four cards in two columns: Morning report, Connections, Weekly jobs, Safety. Rows: label 500 and a 12 muted line, control on the right (dropdown, switch, pill or button). Changes save by themselves.

## 5b. This month

A grid on the dashboard: one row per client, one column per monthly step. It replaces a long list of every client's monthly steps, which was hard to scan. Pictures: `desktop-01`, `phone-02`. Logic: `reference/lib/month.ts`.

| Column | Step | Checked by |
|---|---|---|
| Posts | Post on the Google profile every week | Google |
| Photos | Add 5 new photos | Google |
| Reviews | Reply to all new reviews | Google |
| Map | Check the ranking map | Atlas |
| Report | Tell the client how the month went | You |

- Header: "This month", "December · 13 days left" under it, "6 of 15 done" on the right.
- Squares 22, radius 6, centered. Done: filled `--good` with a check in `--card`. Checks itself: dashed `--text-muted` border, **not a button**. Yours: solid border, a real checkbox (`role="checkbox"`, `aria-checked`). Waiting for Google: dashed and faded.
- Hovering a square shows its note, such as "Add 5 new photos, Riverside Auto: not done. 3 of 5 photos this month".
- The client name opens that client's Local SEO tab.
- Rows stay in the same order as the Clients table. Never re-sort when something is ticked.
- These are the same rows as the "Every month" group on Local SEO, saved in Client Hub. A tick in either place shows in both.
- A legend under the grid: Done, Checked by Google or the team, Tick it yourself, and "Starts again on the 1st. Last month stays saved."
- Phone: logos and the Done column hide, cells tighten. It must fit 390 without scrolling sideways.
- A new month starts at midnight in the owner's time zone, not UTC.

## 6. Pages for one client

Five main tabs, each with small sub-tabs (a segmented control 14px under the tab row). The Log is not a tab: it opens from the **Activity** button at the right of the client header (icon only on a phone). New features become sub-tabs, never new main tabs. Logic: `reference/lib/tabs.ts`.

| Tab | Sub-tabs | Shows |
|---|---|---|
| **Overview** `desktop-08` | — | Summary, the chart card (Google clicks, Visitors, Calls and forms), then Suggested improvements and Top searches side by side |
| **Traffic** | Searches `desktop-09` · Visitors `desktop-10` | Searches: number row (Clicks, Times seen, Click rate, Average position), the chart, then a card with Queries, Pages, Countries, Devices, Search appearance, Days. Position is `warn` above 10, `bad` above 20. Visitors: Visitors and Calls and forms, the chart, "Where visitors came from" |
| **Visibility** | Google `desktop-11` · Local `desktop-14` · AI answers `desktop-23` · Backlinks `desktop-24` | Google = section 7, Local = 7b, AI answers = 7c, Backlinks = 7d |
| **Website** | Pages `desktop-25` · Problems `desktop-13` · Writing `desktop-12` | Pages = 7e. Problems: number row (Hidden pages, Broken links, Load time on a phone, Sitemap), then Fixer's suggestions. Writing: blog idea for this week, then Penny's suggestions |
| **Business** | — (its own 7-step list) | Section 8c |

- Breadcrumb: Clients / client / tab / sub-tab ("Clients / Riverside Auto / Visibility / AI answers"). The Log shows "Activity".
- A main tab remembers its last sub-tab for the session. Switching client keeps the same sub-tab. Opening a client from the dashboard goes to Overview.
- Phone (≤760): tab icons hide and the gap drops to 16px so all five fit at 390 wide; the sub-tab control scrolls sideways if it must.

## 7c. AI answers

Pictures `desktop-23-ai-answers.png`, `phone-20-ai-answers.png`, `dark-07-ai-answers.png`. Checked every Monday; the top bar says "Checked Monday, December 14".
- **Number row (3):** Mentioned in "4 of 20" questions people ask AI, with the change since last month (green up, red down, gray same). Pages AI links to (count, then the paths). Top competitor ("11 of 20", its name).
- **Questions people ask AI** table: question, Google AI, ChatGPT. Each cell is "Linked" (the answer links to the site), "Mentioned" (named, no link) in `ok`, or "No" in muted. Under it a soft coral "Next step" box with one plain suggestion.
- **Ready for AI** card, "3 of 5 done": business details in the code, AI crawlers allowed in robots.txt, llms.txt, direct answers on service pages, same name/phone/address everywhere. A check in `ok` or an alert in `warn`, one plain line each, and "Ask Fixer" / "Ask Penny" on the ones not done.
- Empty: "Atlas runs the first AI check on Monday."

## 7d. Backlinks

Pictures `desktop-24-backlinks.png`, `phone-21-backlinks.png`. Checked every Monday.
- **Number row (4):** Sites linking here (change this month), Links in total, Lost this month (`warn` when above 0, "Worth asking for them back"), Links to dead pages (`warn`, "Fixer can redirect them").
- **New and lost links:** a New (green) or Lost (red) pill, the site, what it links to, "Counts for Google" or "Does not count for Google", the date.
- **Links to dead pages:** the dead address, how many sites link there, "Send to /brake-repair", Ask Fixer.
- **Sites with the most links:** site and since when, links, Counts (Yes/No). Footnote explains "Counts".
- Never show a domain score or spam score: they are guesses that owners can't act on.

## 7e. Pages (meta tags)

Pictures `desktop-25-pages.png`, `phone-22-pages.png`, `dark-08-pages.png`. Read every morning at 6:00 AM from the sitemap.
- **Summary card:** "8 pages in the sitemap", the sitemap address and time, pills "3 good", "4 need work", "1 hidden from Google".
- **Warning strip** when pages are linked on the site but missing from the sitemap.
- **List (left) + detail (right, 340px, sticky).** Filters All / Need work / Hidden. Each row is a button: path, title (one line, cut with …), then Title, Description, Share as one word each ("Good" `ok`; "Too short", "70 letters", "Missing", "No image" `warn`; "Hidden" `bad`). The open row uses `--selected`. The first page that needs work opens by default.
- **Detail:** "On Google" preview (address, blue title cut at 60, description or a muted note that Google will pick text), "When shared on Facebook or X" card (image area, or a gray box saying none), then checks: Title "29 of 60 letters, too short", Description "63 of 155 letters", Shown on Google "No, it says noindex", Share image "1200 × 630" or Missing, Main address "Points to itself". One button: "Ask Penny to fix this page" (only when something needs work).
- Rules from `reference/lib/pages.ts`: title good at 30–60 letters, description good up to 155 and never empty, a page is "hidden" when robots says noindex or the canonical points elsewhere.
- Phone: the list keeps Page and Title only; the detail moves below the list.

## 7. Rankings

Left card: the chosen search in quotes, "Google Maps position at 25 spots around the shop", `RankGrid`, the counts and the note. Right: **What people search nearby** (search, a month, avg. spot and its change). Each search is a button; the picked one is tinted coral. Under it, **Who ranks best for this search**, with the client's row in `--accent-text`, weight 700. Then **Blog idea for this week** with Write a draft (primary) and Another idea. Then Atlas's suggestions.

Dots: 30 round, the rank color at 16% over the card, a 1px ring of the same color, 11.5/600 text in the color. The shop's dot gets a ring in `--text`. Green is 1 to 3, amber 4 to 10, red 11 or lower; past 20 reads "20+". The summary sentence is built by code: "Riverside Auto is in the top 3 on Google Maps at 2 of 25 spots for "brake repair near me"."

## 7b. Local SEO

Pictures: `desktop-14`, `desktop-15`, `desktop-16`, `dark-04`, `phone-14`, `phone-15`. Rankings shows **where** a client ranks. This tab shows **what to do** to move up. The top bar reads "Saved in Client Hub".

**Order**
1. Only when Google is not connected: a coral-tinted card, **Connect the Google Business Profile**, with the primary button.
2. Progress card: ring 56 (coral on `--selected`) with the percent, "13 of 34 steps done · Next step", the step and one button.
3. Left: the six groups. Right, about a third: Google profile this month (3 numbers), Business details with Copy, Recent activity. On a phone the right side goes below.

**The next step** is the first match of: an old name, phone or place on any site, then the first open step. Button: "Compare listings", "Open Google profile", "See Fixer", "See the ranking map" or "Mark done". Primary, unless the Connect card is showing.

**Groups.** A card whose header is a button: title 600, one line, a 80 x 4 bar (coral, green when full; not on a phone), "5 of 8", chevron. The first three start open. Opening is instant.

**A step** (row 10 16, line above)

| State | Box 18, radius 6, in a 28 target | Text |
|---|---|---|
| Open, yours | `--text-muted` border. It is a checkbox | title, why, your note, "Add note" link |
| Open, checked by itself | dashed border. **Not a button** | title, why, what was found, "Checked by Fixer" with its icon |
| Done | filled `--good` with a check | title and note only |
| Waiting for Google | dashed | title in muted. The group's line reads "Connect Google to check these" |

**Who ticks what.** The texts are in the prototype (`STEPS`).

| Checked by | Steps |
|---|---|
| Google | g1 to g8, r3, m1, m2, m3 |
| Fixer | w2, w3, w5, w6 |
| Atlas | r4, m4 |
| The listings table | l2 |
| You | l1, r1, r2, w1, w4, a1 to a4, m5 |

Each listing in the table also counts as one step. "Every month" starts again on the 1st, and the old month is kept.

**Compare listings.** A sheet, 40 from the top and 48 from the sides, up to 1320 wide. "Detail" and "Your details" (on `--sidebar`) stay in place while the sites scroll sideways. Cells are buttons: ✓ Same good, ! Different warn, ✕ Old bad (name, phone or place), ! Missing warn, and muted for "Not used here", "Waiting" and "Not listed". The picked cell is tinted coral. The panel below shows both texts, with the words only one side has marked: green on yours, red and crossed out on theirs. Buttons: Copy text, Open {site}, and the primary **Mark as fixed** or **Mark as sent**. It opens on the most serious cell.

On a phone it fills the screen. Sites are chips in a row, worst first, and each detail opens in place.

**Common misses**
- No map here. Rankings has it.
- A step that checks itself must not look or act like a button.
- "Mark as fixed" updates the table, the counts, the ring and the next step together.
- No logos or letter tiles for Yelp and the others. Names only.
- Connected, but a number is missing: hide that number. Never show 0.

## 8. Words

Short, warm, for a shop owner. Sentence case. No "please", no "successfully", no exclamation marks, no jargon without an explanation.

| Say | Not |
|---|---|
| Seen / Times seen | Impressions |
| Spot / Average position | SERP rank |
| Calls and forms | Conversions, key events |
| Needs you, Quick win, All good, Setting up | Critical, Opportunity, Healthy, Pending |

## 8b. Log

The last tab for each client. It answers one question: what did the team do, and does anything need me? **Never show JSON, code, stack traces or Google's own error text on this page.** Pictures: `desktop-17-log.png`, `phone-17-log.png`, `dark-05-log.png`.

- **Days, newest first.** A small day heading ("Today · December 19"), then rows. Times are Florida time, shown in the top bar.
- **Four kinds of row**, each with a 16px icon (notes and warnings sit in a 24px soft tile):
  - `ok`: a small green check, no tile. One plain sentence ("Fixer checked 30 pages. All good.").
  - `warn`: the alert icon, warm tile, warn color title. Always says what could not be read and what still worked.
  - `note`: a team note written by Claude. The agent's icon in a coral tile, with the agent's name. Plain summary, then small tags in the owner's words ("Content", "Affects SEO"), then "What to check".
  - `you`: something the owner did (approved a draft, ticked a step). The user icon.
- **Errors become fix steps.** A known Google error turns into a numbered list of exactly what to switch on, with a button to the right page ("Open Google Cloud"). Nobody should need to read Google's message.
- **Repeats are merged.** The same result twice on one day shows once, with "ran 2 times, same result" in muted text. An older day with the same problem shrinks to one line: "Still the same. The steps to fix it are under December 19."
- **Raw data stays hidden.** "See the N changed files" opens a plain list (what, size). "Copy raw data" sits at the bottom of that list and copies the JSON for support. It is never rendered.
- **Filters** at the top: All / Team notes N / Problems N. Counts follow the filter's data, not the page.
- **Phone:** the same rows full width; the empty top bar is hidden on this tab.
- **Empty:** "Nothing yet. The team's first check runs tomorrow at 6:00 AM."

## 8c. Business

The last tab for each client: the 7-step brand and Google Ads worksheet that used to live in Client Hub. Every label, hint, placeholder, limit and status rule is in `build/business-info-export.md`; this section says what changed in the redesign. Pictures: `desktop-18-business.png` (step 2 with Claude's drafts), `desktop-22-message.png`, `desktop-19-keywords.png`, `desktop-20-adtext.png`, `desktop-21-yourbusiness.png`, `phone-18-business.png`, `phone-19-adtext.png`, `dark-06-adtext.png`.

- **One page, no routes per step.** A progress card on top ("2 of 7 done · About 50 min left", coral bar, "Next up: … · it unlocks steps 3 and 4", Continue setup only when you are not already on that step). Below: a 232px step list on the left (two parts, Brand and Google Ads), the open step on the right.
- **Step list rows:** 22px circle (done = green check, up next = coral with ink number, else gray number), title, small status line ("Done", "Up next · 10 min", "Needs step 2", "2 of 5 answered"). Blocked steps stay clickable; the step explains what is missing with a link.
- **Wording:** Ali fills this in for each client, so it says "they", "their business", "the owner".
- **Claude writes the first draft.** The old copy-to-ChatGPT box becomes one gray box: spark icon, "Not sure? Claude can write the first draft.", and one button ("Draft 3 groups with Claude", "Fill empty lines with Claude", "Write 10 taglines with Claude", "Write this ad with Claude"). While it runs: "Claude is writing… About 20 seconds. You can keep editing." Missing inputs show first in a warm box with "Add in step N" links.
  - Steps 2 and 4 show answers as cards with **Keep** (turns into a coral **Kept**; press again to undo). Kept items appear as normal editable fields below.
  - Steps 3 and 7 **fill only empty fields** and never overwrite what is typed.
  - "Draft again" asks for a new set. Nothing is saved until it is kept or typed.
- **Step 1:** name, phone, address and hours show read-only in a "From Client Hub" box; Client Hub still owns them.
- **Step 2:** "Check them against competitors" appears once a group exists. Each group gets a verdict pill (Validated green, Partly validated amber, Not validated red) and one plain line, never the raw competitor list.
- **Step 3:** Key message has a live word count, red above 12.
- **Step 6:** groups are cards (name, niche, keyword table). "A month" and "Click cost" are read-only and come from Atlas; unknown is "—"; a new keyword shows "Checking tonight" until Atlas has a number. Summary line per group. Delete group asks to confirm.
- **Step 7:** keyword group switcher (segmented), three cards with "4 of 15 · at least 3 · 30 letters each" (warm colour when below the minimum) and a counter per line (warm at limit − 3, red over). Callout chips from step 1 features. Live phone ad preview on the right; on a phone it moves below.
- **Footer of the step card:** "Saved just now · Used for: …", Back, and one coral "Save and continue" (last step: "Save and finish"). Saving is automatic; the button only moves on.
- **Tips** ("Too vague / Clear") under the card on steps 1, 2 and 5.
- **Phone:** the step list becomes a scrolling row of pills; two-column fields stack; the Claude button and Keep buttons go full width.

## 8d. Claude at work

Every place Claude writes (Business tab buttons, Writing drafts, "Ask Penny to fix") uses one box: `reference/components/ClaudeWorking.tsx`. Keyframes are in `theme.css` (`cw-*`). Pictures: `beat-1-idle.png` … `beat-6-kept.png`, `beat-dark-thinking.png`, and the "Claude thinking" boards on the canvas.

| Beat | What moves | Timing |
|---|---|---|
| 1 Idle | Nothing. One button with the spark. | — |
| 2 Thinking | Box border warms to coral 35%. A coral arc (20 of 82 units) turns around the spark; the spark breathes (scale 1.18, 18°). The status line slides up to the next stage. A 2px coral bar fills 18% → 52% → 84%. "1 of 3" on the right. For list answers, 3 gray placeholder cards rise in, 80ms apart, and pulse. | arc 1.6s linear loop · breathe 1.6s · line 450ms · bar 900ms · pulse 1.2s |
| 3 Arriving | Placeholders are replaced by real cards, 260ms apart. Each rises 8px and fades in; its text is revealed left to right. | rise 400ms · write 600ms |
| 4 Done | Arc fades out, the line says what came back ("Claude drafted 3 groups"). Keep → Kept fills coral with a small pop. | pop 350ms |

Rules:
- **Status lines are real.** The worker writes its stage (0 read, 1 think, 2 write) to the job; the page shows the matching line from the step's three lines. Never loop or invent stages. If writing runs long, the last line just stays.
- Lines are short plain verbs, ending with "…": "Reading what they sell", "Thinking about who needs it most", "Writing 3 groups". Each Business step has its own three (see `BIZ_THINK` in the prototype).
- Fill-in answers (steps 3 and 7) skip the placeholder cards; the fields fill in when done.
- Failed: the box says "Claude could not write this one. Nothing was saved." with Try again. No red box, no error text.
- The status line is a `role="status"` live region, so screen readers hear each stage once. Placeholders are hidden from them.
- **Reduced motion:** no arc, breathing, pulse, rise, write or pop. Only the text changes and the cards appear.

## 9. Accessibility

Real buttons, labels and tables. Controls are 32 high on a computer and 36 to 40 on a phone, with a 44 hit area for anything tapped often. Focus ring 2 wide in `accent`, 2 away. Open tabs and filters use `aria-pressed`. The chart and the map each have a one-sentence label. Text contrast 4.5 to 1 or better. The page works at 200% zoom.

## 10. Real-life states the pictures do not show

| State | Show |
|---|---|
| Google has fewer than 14 days | The line for what exists, and "Not enough days to compare yet" in place of the change |
| No key events in Analytics | "Not tracked" in place of the number, and "Set up calls and forms in Analytics" |
| No Analytics or no Search Console | The tab with one line on what is missing and a Connect button |
| Last night's check failed for a client | Yesterday's numbers, and under the client's name: "! Last check failed. Showing December 16." |
| Claude failed but the numbers arrived | New numbers, and "The team could not write suggestions today." |
| All of one client's clicks vanished and the property is `https://` | The amber one-address note on Searches, with a link to add a Domain property |
| No address | Atlas asks for it, with one field |
| No clients at all | Dashboard with "Add your first client" |
| Client Hub cannot be reached | Local SEO works from the last copy. Under the title: "Client Hub is offline. Your ticks are saved and will be sent later." |
| A listing nobody has read yet | "Not read yet" in grey. It is not a match |
| Both themes | Every state above in light and in dark |
| A long client name | One line with an ellipsis in the sidebar, two lines elsewhere |
| 30 clients | The client list scrolls, and search filters it. Dashboard, Drafts and Settings stay reachable |
