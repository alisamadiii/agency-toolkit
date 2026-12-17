# Design spec

The source of truth for how the app looks and behaves. Sizes are px unless marked rem. Colors are names from `tokens.json`. Pictures are in `screens/`.

## 1. Common misses

Check these first. They are what usually goes wrong.

1. **Two bars on the left, not one.** Clients in the 92 wide rail, the team in the 248 wide sidebar. The sidebar only shows when a client is open.
2. **Clients have no emoji.** Their own logo, or only the name.
3. **The chart morphs.** It does not redraw, fade or grow from zero.
4. **One blue button per page**, on the first suggestion. The other Approve buttons are grey (`buttonSecond`).
5. **Average position is upside down.** 1 is at the top, and a lower number is green.
6. **The map has no streets.** Only two distance rings and 25 dots.
7. **The dropdown arrow is 18 in from the right**, drawn by us.
8. **Cards have no border and no shadow.** They stand out by color only.
9. **"Not tracked" is not 0.** See section 10.

## 2. Layout

| Part | Value |
|---|---|
| Rail | 92 wide, `rail` color, padding 22 6, items 80 wide, gap 6 |
| Rail item | icon 46, label 0.8125rem weight 500, gap 6, padding 8 0, radius 16. Open: `selected` background, `text` label. Closed: `textMuted` |
| Rail badge | 20 circle, `red`, dark text, 3 ring in the rail color, top 2 right 10. "!" on a client that needs you. A number on Drafts |
| Sidebar | 248 wide, `sidebar` color, padding 24 12 20. Client name 1.25rem 700, status under it, then 7 rows of 54 with icon 38: Sunny, Scout, Pulse, Atlas, **Local SEO**, Penny, Fixer. Last check time at the bottom |
| Top bar | sticky, at least 68 high, `topbar` class (blurred). Left: date or context. Right: range control |
| Content | padding 20 36 56, up to 1400 wide, 28 between sections |
| Page header | emoji 84, title and lead, gap 22 |
| Card | `card` color, radius 22, padding 20 |

**Phone, 760 and under.** The rail and sidebar become two rows on top that scroll sideways, with no scrollbar showing. Side padding is 16. Buttons in a suggestion share the full width. The dashboard table keeps Client, Google clicks and To approve. Scout's four numbers become 2 by 2. The "2 mi" and "4 mi" labels hide. The page itself must never scroll sideways.

Rail order: Dashboard, Drafts, clients (needs you first, then by name), Add client, Settings.

## 3. Motion

| What | From, to | Time and curve |
|---|---|---|
| Any press | scale 1 to 0.97, on pointer down | 60 ms in, 180 ms out, ease-out |
| Sheet opens | y 14, scale 0.97, opacity 0, to rest | 260 ms, `ease-brand` |
| Sheet closes | gone at once | 0 |
| Chart, new data with the same number of points | each point moves from where it is on screen now | critically damped spring, response 0.36 s |
| Chart, different number of points (7, 28, 13) | jump | 0 |
| Chart, pointer moves | line and dot follow the nearest point | no animation |
| Map dot changes rank | background color. The number swaps at once | 220 ms ease-out |
| Switch | knob moves 20 | 220 ms, `ease-brand` |
| Page change | none | 0 |

Every motion can be interrupted: a second click during the chart's move continues from the current position and speed. With reduced motion on, all of the above happen at once. Never use `ease-in-out`, bounce, fade-in on scroll, or count-up numbers.

## 4. Parts used everywhere

**Suggestion row.** Priority (colored words), title, why, optional "Now" and "New" lines, then the agent's emoji at 28 with "Found by Scout, written by Penny". On the right: **Not now** and **Approve**.
- Priority colors: "Fix now" `red`, "Quick win" `amber`, "When you have time" `textMuted`.
- After Approve: "✓ Preparing a draft" in green, with Undo. After Not now: "Skipped", with Undo.
- Nothing to show: "✓ All clear. Nothing to approve here."
- Under the list: "Approving only prepares a draft. Nothing goes live until you publish it."

**Number tile.** Label, big number, change. "Up from 60" green, "Down from 61" red, "Same as before" soft grey. For average position: "Better than 9.6" or "Worse than 11". The tiles are buttons that pick what the chart shows.

**Chart.** Use `LineChart`. The heading is the metric's name, and while the pointer is on the chart it becomes "Dec 10: 7, was 9". "3 months" has 13 weekly points: "Week of Sep 15: 59, was 56".

**Tables.** Real `<table>`, numbers right-aligned with `tabular-nums`, hairline between rows, none after the last.

**Logo.** Use `ClientLogo`. In lists, keep the empty space so names line up. In the rail, a client with no logo is only its name.

## 5. Pages for all clients

**Sign in** (`desktop-07`). Five team emoji at 54, "Your SEO team", one password field, Sign in. Wrong password: "That password is not right. Try again." under the field.

**Dashboard** (`desktop-01`). Sunny's emoji, "Good morning, Ali" (afternoon after 12, evening after 18), Sunny's summary. Four totals: Google clicks, Visitors, Calls and forms, Waiting for your OK. Then **Your clients**, one row each, and the whole name is the button. Then **Do these first**, all clients' suggestions by priority, five at first and then "Show 4 more".

**Add a client** (`desktop-02`). A sheet, 560 wide, radius 26, over a 60% black cover. Lists websites in the Google account that are not clients yet. Picking one fills both dropdowns. Escape and Cancel close it. Focus goes in on open and back to the button on close. The line under the dropdowns:

| Case | Text | Color |
|---|---|---|
| Both, whole domain | ✓ Both are connected. | green |
| `https://` property | ! This covers one address only, with or without www. A whole domain property never misses visitors. | amber |
| No Analytics | ! Without Analytics, Pulse has no visitor numbers for this client. | amber |
| No Search Console | ! Without Search Console, Scout has no search numbers for this client. | amber |
| Neither | ! Choose at least one so the team has something to read. Add client does nothing yet | amber |
| None left | Every website in your Google account is already added. | grey |

**New client** (`desktop-03`). Shown until the first report. Logo, Search Console, Analytics, Local rankings, each with its state.

**Drafts** (`desktop-04`, `desktop-05`). List on the left with the maker's emoji, the open draft on the right.
- Fixes and titles: two result previews, "On Google now" and "After you publish" with a blue ring.
- Blog posts: the whole post, a slot for a real photo, and any questions for the client in amber.
- Buttons: **Publish to website**, **Ask for a change** (opens a text box and Send), **Discard**.
- States: Publishing, "✓ Published to the website", "Being changed", "Discarded", and failed with the reason and Try again.
- If the client has no connected repo, the blue button reads **Copy the change**, and then "Mark as done".

**Settings** (`desktop-06`). Four groups: Morning report, Connections, Weekly jobs, Safety. Changes save by themselves. A broken connection reads "! Not connected" in amber, with what to do.

## 6. Pages for one client

| Page | Shows |
|---|---|
| **Sunny** `desktop-08` | Client name as the title, summary, "See local rankings", three tiles and the chart, suggestions from everyone, top searches |
| **Scout** `desktop-09` | Clicks, Times seen, Click rate (CTR), Average position. Then six tabs: Queries, Pages, Countries, Devices, Search appearance, Days. Columns: name, Clicks, Seen, CTR, Spot. Spot is amber above 10 and red above 20 |
| **Pulse** `desktop-10` | Visitors and Calls and forms, the chart, where visitors came from as bars |
| **Atlas** `desktop-11` | See section 7 |
| **Penny** `desktop-12` | Blog idea for this week, then suggestions she wrote |
| **Fixer** `desktop-13` | Hidden pages, Broken links, Load time on a phone, Sitemap. Then suggestions |

Switching client in the rail keeps the same agent open. Opening a client from the dashboard goes to Sunny.

## 7. Atlas

Left card: the chosen search in quotes, `RankGrid`, the counts. Right: **What people search nearby** (search, searches a month, average spot and its change) where each search is a button that updates the map and the second table, and **Who ranks best for this search** (the client's row in `blueText`, weight 700). Then **Blog idea for this week** with Write a draft and Another idea. Then Atlas's suggestions.

Green is 1 to 3, amber 4 to 10, red 11 or lower. Anything past 20 reads "20+". The lead sentence is built by code: "Riverside Auto is in the top 3 on Google Maps at 2 of 25 spots for "brake repair near me"."

## 7b. Local SEO

Pictures: `desktop-14`, `desktop-15`, `desktop-16`, `phone-14`, `phone-15`. Atlas shows **where** a client ranks. This page shows **what to do** to move up. It is a page, not an agent. Emoji: `local.svg`. The top bar reads "Saved in Client Hub".

**Order on the page**
1. Header, with "See local rankings" to Atlas.
2. Only when Google is not connected: **Connect the Google Business Profile**, with the blue button.
3. Progress card: ring 92 (stroke 9, `green` on `#48484a`), "13 of 34 steps done", the next step and one button.
4. Left: the six groups. Right, 320 wide: Google profile this month, Business details with Copy, Recent activity. On a phone the right side goes below.

**The next step** is the first match of: an old name, phone or place on any site, then the first open step. Button: "Compare listings", "Open Google profile", "See Fixer", "See the ranking map" or "Mark done". Blue, unless the Connect button is on the page.

**Groups.** A card with a header button of at least 76: title, one line, bar 88 x 6 (not on a phone), "5 of 8", arrow. The first three start open. Opening is instant. A full group shows "✓ 8 of 8" in green.

**A step**

| State | Circle, 26 in a 44 target | Text |
|---|---|---|
| Open, yours | `#8e8e93` ring. It is a button | title, why, your note, "Add note" |
| Open, checked by itself | dashed ring. **Not a button** | title, why, what was found, "Checked by Fixer" |
| Done | filled `green` with a dark tick | title and note only |
| Waiting for Google | dashed ring | title only, in grey. The group's line reads "Connect Google to check these" |

**Who ticks what.** The texts are in the prototype (`STEPS`).

| Checked by | Steps |
|---|---|
| Google | g1 to g8, r3, m1, m2, m3 |
| Fixer | w2, w3, w5, w6 |
| Atlas | r4, m4 |
| The listings table | l2 |
| You | l1, r1, r2, w1, w4, a1 to a4, m5 |

Each listing in the table also counts as one step. "Every month" starts again on the 1st, and the old month is kept.

**Compare listings.** A sheet, 40 from the top and 50 from the sides, up to 1340 wide. "Detail" and "Your details" stay in place while the sites scroll sideways. Cells: ✓ Same green, ! Different amber, ✕ Old red (name, phone or place), ! Missing amber, and grey for "Not used here", "Waiting" and "Not listed". Picking a cell fills the panel below, where the words only one side has are marked: green on yours, red and crossed out on theirs. Buttons: Copy text, Open {site}, and the blue **Mark as fixed** or **Mark as sent**. It opens on the most serious cell.

On a phone it fills the screen. Sites are buttons in a row, worst first, and each detail opens in place.

**Common misses**
- No map here. Atlas has it.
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

## 9. Accessibility

Real buttons, labels and tables. Touch targets 44 or more. Focus ring 3 wide in `blue`, 2 away. Open tabs and filters use `aria-pressed`. The chart and the map each have a one-sentence label. Text contrast 4.5 to 1 or better. The page works at 200% zoom.

## 10. Real-life states the pictures do not show

| State | Show |
|---|---|
| Google has fewer than 14 days | The line for what exists, and "Not enough days to compare yet" in place of the change |
| No key events in Analytics | "Not tracked" in place of the number, and "Set up calls and forms in Analytics" |
| No Analytics or no Search Console | The agent's page with one line on what is missing and a Connect button |
| Last night's check failed for a client | Yesterday's numbers, and in the sidebar: "! Last check failed. Showing December 16." |
| Claude failed but the numbers arrived | New numbers, and "The team could not write suggestions today." |
| All of one client's clicks vanished and the property is `https://` | The amber one-address note on Scout, with a link to add a Domain property |
| No address | Atlas asks for it, with one field |
| No clients at all | Dashboard with "Add your first client" |
| Client Hub cannot be reached | Local SEO works from the last copy. Under the title: "Client Hub is offline. Your ticks are saved and will be sent later." |
| A listing nobody has read yet | "Not read yet" in grey. It is not a match |
| A long client name | One line with an ellipsis in the rail, two lines elsewhere |
| 30 clients | The rail scrolls by itself. Dashboard, Drafts and Settings stay reachable |
