# Build spec

## 1. The whole thing

```
Google (Search Console, Analytics, PageSpeed)   DataForSEO (weekly)
                    \                             /
                     worker: collects, checks, saves
                                   |
                               Postgres
                              /         \
        askClaude: numbers in,           web: the pages
        checked suggestions out                 |
                              \                 | Approve, Publish
                               Discord      jobs table, back to the worker
```

Two containers from one repo, plus Postgres:
- **web**: Next.js App Router. Has `DATABASE_URL` and `SESSION_SECRET`, and nothing else. It never calls Google, Claude or GitHub.
- **worker**: a long-running Node process. Has every other secret. Runs the schedule and the `jobs` table. The Claude CLI is installed here, at a **pinned version**.

Keep the app off search engines (`noindex` header) and behind the password.

## 2. Secrets

| Name | Container |
|---|---|
| `DATABASE_URL` | both |
| `SESSION_SECRET` | web |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `PAGESPEED_API_KEY` | worker |
| `CLAUDE_CODE_OAUTH_TOKEN` | worker |
| `GOOGLE_BUSINESS_REFRESH_TOKEN` | worker |
| `CLIENT_HUB_URL`, `CLIENT_HUB_TOKEN` | worker |
| `DISCORD_WEBHOOK_URL` | worker |
| `GITHUB_TOKEN` | worker |
| `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` | worker |

Do not set `ANTHROPIC_API_KEY`. The CLI would use it and bill the API instead of the plan.

Passwords: Argon2id in `settings.password_hash`, a signed httpOnly, Secure, SameSite=Lax cookie for 30 days, and 5 wrong tries in 15 minutes locks sign-in for 15 minutes.

## 3. Google

**Connect once.** `pnpm google:connect` runs on the owner's computer: it opens Google's approval page with a loopback address and PKCE, then prints the refresh token for Coolify. Scopes: `webmasters.readonly` and `analytics.readonly`, nothing more.

**Find websites** for Add a client: Search Console `sites.list` (skip `siteUnverifiedUser`) and Analytics Admin `accountSummaries.list`. Match by domain name. For Analytics, read each property's web stream address.

**Search Console** `searchAnalytics.query`, for each range and each period:

| Need | Dimensions |
|---|---|
| Chart and Days | `date` |
| Queries, Pages, Countries, Devices | one call each: `query`, `page`, `country`, `device` |
| Search appearance | `searchAppearance` alone. It cannot be mixed with others |

- Ask for final data only, and find the newest finished day first by asking for the last 10 days by `date`. It is usually 2 to 3 days behind. Use that day as `lastDay` in `periods()`. Show it as "Google data to Dec 14".
- First run: fetch 182 days. After that, re-read the last 10 days, because Google still corrects them.
- Position is weighted by impressions. Use `averagePosition()`.
- The queries never add up to the total, because Google hides rare searches. Totals always come from the `date` rows. Never "fix" the difference.
- Store the top 250 rows of each kind. The page shows 10 and "Show more".

**Analytics Data** `runReport`:
- Visitors: `activeUsers` by `date`. For a period's total, ask again with no dimension. People cannot be added up across days.
- Calls and forms: `keyEvents`. First check that the property has key events. If it has none, save null and show "Not tracked".
- Sources: `sessionSource` and `sessionMedium`, grouped into plain names.
- **Google Maps visits look like Google search** unless the link on the client's Business Profile has a tag. Only show "Google Maps" when the source rows carry one, such as `?utm_source=google&utm_medium=organic&utm_campaign=maps`. Otherwise fold it into "Google search", and let Pulse suggest adding the tag.

**Fixer's checks**, daily:
- Read `sitemap.xml` (follow an index, up to 200 pages). For each page: status, redirects, `noindex` in the tag and in the header, canonical, title, description.
- Hidden page: one in the sitemap, or one that had clicks in the last 91 days, that is now `noindex`, blocked by robots.txt or broken.
- Broken links: internal links only.
- Phone speed: PageSpeed Insights, mobile, home page plus the top 3 pages by clicks. Show the largest contentful paint.
- Be polite: 2 requests at a time per site, 10 seconds each, our own user agent. Only fetch the client's own domain and refuse private addresses, so a redirect cannot reach the server's own network.

**Logo.** The picture in Search Console is the site's favicon, and the API does not return it. Read the home page for `apple-touch-icon`, then the largest `icon`, then `/favicon.ico`. Save PNG at 128. Skip anything under 32. Clean SVG by converting it to PNG. Nothing found: null.

**www and non-www.** If the property is a URL prefix, compare it with the home page's final address. If they differ, the numbers are wrong, not low. Show the amber note and send `property_covers_whole_domain: false` to Claude. This happened on a real client: the site moved to www and the old property fell to zero.

## 4. Claude

Use `reference/lib/ask-claude.ts` unchanged. Why it is written that way:
- `--bare` ignores `CLAUDE_CODE_OAUTH_TOKEN`, so it cannot be used with the plan. The docs say `--bare` will become the default for `-p` one day. **Pin the CLI version** and run one test call after every upgrade.
- `--tools ""` removes every tool. The run only turns numbers into words.
- The folder is empty and the environment is clean, so no project file, hook or secret can reach it.
- Some failures print on stdout, so the error keeps both.

| Run | When | Prompt | Answer |
|---|---|---|---|
| Daily, one per client | after collecting | `prompts/daily.md` | `schemas/daily.json` |
| Blogs, one per client | weekly | `prompts/blogs.md` | `schemas/blogs.json` |
| Draft | after Approve or Write a draft | `prompts/draft.md` | `schemas/draft.json` |

**Daily input**, kept under about 60 KB: client name, city, industry, `property_covers_whole_domain`, totals for each range and period, the last 28 days, top 50 queries and pages with both periods, devices, countries, appearance, sources, checks, the latest ranks, page titles, and `already_suggested` (fingerprint, title and status from the last 60 days).

**After every answer**, before saving:
1. Validate against the schema again with Ajv.
2. Run `unknownNumbers()` on the summary and on each title and why. If a number is not in the input, drop that suggestion and log it. For the summary, use a plain sentence made by code.
3. `page_url` must be on the client's domain.
4. Skip fingerprints that exist. "Not now" comes back after 7 days, at most twice.
5. Keep at most 8 open suggestions for each client.

A failed run is tried once more. Then the numbers are shown without new suggestions. On a usage limit, stop all runs, keep the numbers, and say so in Discord.

## 5. The morning

Times are in the owner's time zone. Everything for one client is separate: one failure never stops another.

1. Report time minus 90 minutes: collect, 3 clients at a time.
2. Claude, one client at a time.
3. Work out each status with `clientStatus()`. Never ask Claude for the status.
4. At report time: send Discord once, even if some clients failed.

```
Good morning, Ali. 1 of 3 clients needs you.
✕ Riverside Auto: the brake repair page is hidden from Google
! Palm Donuts: one quick win
✓ Oakleaf Landscaping: all good
https://seo.yourdomain.com
```

Weekly, on the chosen day: local rankings, then blogs. `runs` has one row for each job, client and day, so a restart never does the same work twice. If nothing has finished by report time plus 2 hours, send "The morning report did not finish" to Discord. The owner must never have to guess.

## 6. Atlas

Needs the client's address. Ask for it, look the place up once, and save `place_id`, `lat` and `lng`. The owner confirms the match.

- **Searches:** start from Search Console queries and the services on the site. Get monthly volume from DataForSEO's Google Ads search volume for the metro area. The owner keeps up to 10.
- **Ranks:** for each search and each of `gridPoints()`, one Google Maps request with the coordinate, through the standard queue. Find the client by `place_id`, never by name. Not in the results: 21.
- **Rivals:** average rank over the 25 points for every place seen, missing points as 21. Keep the top 3.
- **Change:** this week's average against last week's. Under 0.3 is "No change".
- Cost: 10 searches x 25 points is 250 requests for each client each week. Show the real spend in Settings, and stop at a monthly limit the owner sets.

## 6b. Local SEO

**One checklist, two apps.** Client Hub owns it, because the client sees it there. This app keeps a copy.
- Look at Client Hub's code first. Its tables and routes were not available when this was written, so match the names below to what is really there.
- Client Hub needs three small routes, for a server token only: read one project's details, steps and listings; save one step; save one listing. Limit the token to those routes.
- The worker reads all projects each morning and when a client is opened. If the copy is over 5 minutes old, show it and refresh behind it.
- A tick saves here at once with `needs_push`, adds a `hub_push` job, and is sent within seconds. If both sides changed the same row, the newer `updated_at` wins.
- Steps that check themselves are worked out here and sent there. Nobody can tick them by hand in either app.
- No `hub_project_id`: the checklist lives only here, and the top bar reads "Saved here".
- The dashboard's "This month" grid reads the same `local_steps` rows (m1 to m5, `for_month` = the 1st, in the owner's time zone). Use `lib/month.ts` for the cell states. One query for all clients, not one per client.

**Google Business Profile.** The owner's API access is approved. Use the Google Cloud project that was approved.
- The only scope is `business.manage`, which can also edit. So it gets its own consent and its own token, apart from the read-only one, and one `googleBusiness()` helper that sends **GET only**. A test proves that any other method throws.
- The owner must be a manager of the profile. Match it to the client by website, then let the owner confirm.
- Read each morning, after checking the current API docs: verified or not, title, phone, categories, website, hours, address or area, services, links, photos, posts, reviews with replies, and daily views, calls and website clicks.
- Performance numbers come late. Compare the same number of days in both months, up to the last day Google has.

| Step | Done when |
|---|---|
| g1 to g6 | verified, main category set, title equals `client_details.name`, address or area set, every service on the website is on the profile, hours set |
| g7, g8 | 10 photos or more; a website link and a booking, order or quote link |
| r3, m3 | no review older than 2 days without a reply; no new review this month without one |
| r4 | more reviews than the best of Atlas's rivals |
| m1, m2 | a post in every week so far this month; 5 new photos this month |
| m4 | the local job finished this month |
| w2, w3, w5, w6 | Fixer found LocalBusiness schema on each page, the same name and phone in the footer, under 3 seconds, links from service pages to city pages |

**Other listings** have no shared API. Someone looks at the site and types in what it says. Do not scrape them, because most forbid it. Use `reference/lib/listings.ts`: a field that nobody has read is "unknown", never "same". Pass open steps to the daily Claude run in `already_suggested`, so that the team does not suggest them twice.

## 7. Drafts and publishing

Approve or Write a draft adds a job. Claude writes the draft, and the page shows "Preparing a draft" until it is ready.

**Publish to website** means a pull request, and it is the only thing that changes a client site:
1. The client has `repo` set. The worker makes a branch and changes only the files the draft needs.
2. It opens a pull request with the before and after. When the checks pass, it merges, because the owner already pressed Publish on this exact draft.
3. It then reads the live page. "Published" appears only when the change is really there, within 15 minutes. If not, show "failed" with the reason.

For finding the right file in a repo, start with the simple cases: a title, a description, a `noindex` tag, or a new Markdown post. If the worker cannot find exactly one place to change, it stops and offers **Copy the change**. No guessing.

With no repo (Wix, Shopify, Google profile changes): **Copy the change** and "Mark as done".

Undo after publishing opens a pull request that reverts it. It is not instant, so say "Undoing" until it is live.

## 7b. Log

- Every job writes rows into `log_entries` (see `schema.sql`) when it finishes, already in plain words. Build them with `reference/lib/log-words.ts`; its tests show the expected sentences.
- Keep Google's answer in `raw` only. Map known reasons to fix steps: `SERVICE_DISABLED` / `accessNotConfigured` → the API names to switch on and a Google Cloud link with the project id; `PERMISSION_DENIED` → ask the owner for access; `invalid_grant` → reconnect Google. Anything else: "Google did not answer, the team will try again tomorrow."
- Claude's notes come from the JSON schema, then are written as rows. Area labels go through `areaLabels()`, which drops unknown ones instead of showing raw codes.
- Group same-day repeats with `groupRepeats()`. Team notes are never grouped.
- Keep rows for 90 days.

## 7c. Business

- **Data:** `business_answers` and `ad_groups` in `schema.sql`, same shapes as the Client Hub export. Save rules from the export (trim, keep inner blanks in positional lists, drop trailing blanks and empty lists, limits). Name, phone, address, hours and logo are read from Client Hub, never copied.
- **Move from Client Hub, once:** before the Hub drops `agency_client.business_info` and `ad_campaigns`, run a script that reads both for each client, maps `segments` with `splitSegment()`, turns Keyword Planner text like "50" or "2.77" into numbers (anything else becomes null), and inserts. Run it twice to prove it is safe to repeat (upsert by client and group id). Only then can the Hub cleanup in export section 10 go ahead.
- **Status:** `stepStates()` in `reference/lib/business.ts`. Computed on read, never stored. The dashboard can show "Business 4/7" from it.
- **Claude runs:** the web app has no Claude, so each button adds a `business_draft` job (`{client_id, step, group_id?}`); the worker builds the input from saved answers with `fillPrompt()`, runs the prompt in `prompts/business.md`, checks the schema, and stores the result for the page to pick up. Same CLI rules as section 4. Lines over the letter limit are cut at a word, never sent on.
- **Competitor check (prompt B) needs the web.** Every other run keeps `--tools ""`. For this one only, allow the web search and web fetch tools and nothing else, still in the empty folder with no secrets. Treat what comes back as data. Confirm with the owner before turning it on; until then hide the button.
- **Step 6 numbers:** Atlas fills `avgMonthlySearches` and `maxCpc` (Keyword Planner, client's area) for new keywords in its nightly run. Never let a person type them; unknown stays null and shows "—".
- **Paste:** multi-line paste into an ad line goes through `splitPaste()`.
- **Stages for the thinking animation:** the worker sets `jobs.stage` to 0 when it builds the input, 1 when it starts `claude -p`, and 2 when the first bytes come back. The page polls the job every 1.5s (or listens, if you add it) and shows the matching line. No timers on the page.

## 7d. Pages, AI answers and Backlinks

- **Pages (daily, 6:00 AM, Fixer's run):** read `/sitemap.xml` (follow sitemap index files, max 500 pages). For each page, a plain GET with the app's own user agent, one request a second, 10s timeout, no JavaScript. Read `<title>`, meta description, meta robots and the `X-Robots-Tag` header, canonical, `og:image` (fetch its size once a week). Collect internal links from the home page and menus to find pages missing from the sitemap. Store in `site_pages`; checks come from `reference/lib/pages.ts`. No data service, no cost.
- **AI answers (weekly, Monday):** needs a paid data service that returns Google AI Overviews and ChatGPT answers for a question (for example DataForSEO; compare price and terms before picking, and check usage per client). Questions: Claude proposes 15 to 20 per client from the Business answers, keywords and city; Ali approves them in Settings, and only approved ones are checked. For each answer, store whether the site is linked, mentioned by name, or not there, which of its pages are linked, and which competitors are named. "Ready for AI" checks are local and free: LocalBusiness schema found on the home page, robots.txt allows GPTBot and Google-Extended, `/llms.txt` exists, service pages have a questions block, name/phone/address match the Business Profile.
- **Backlinks (weekly, Monday):** from the same data service. Keep only what the page shows: linking sites, totals, new and lost since last week, links pointing at pages that return 404 (with the best page to redirect to), and whether each link counts (not `nofollow`/`ugc`/`sponsored`).
- Until a data service is chosen, AI answers and Backlinks show their empty states. Never show made-up numbers.
- The data service key lives only in the worker's Coolify variables.

## 8. Milestones

Deploy at the end of each one. Each is useful alone.

1. **Real numbers.** Repo, containers, database, sign-in, Google connect, Add a client, collecting, Dashboard, Sunny, Scout and Pulse. No Claude yet.
2. **Looks right.** Every page and state from the design spec, on phone too, compared with `design/screens/`.
3. **The team thinks.** Fixer's checks, the daily Claude run, suggestions, Discord, Settings.
4. **The team writes.** Approve, Penny, Drafts, change requests, publishing by pull request.
5. **Atlas.** Local searches, the map, rivals, weekly blogs.
6. **Local SEO.** The checklist, the Client Hub link, Google Business Profile, Compare listings. The checklist and listings do not need Atlas, so this can come before 5.

## 9. Decisions to confirm with the owner

- Which data service for AI answers and Backlinks, and the monthly budget for it (7d)?

- Allow web search for the Business tab competitor check (7c)?

| Question | Until then |
|---|---|
| Which client sites are in GitHub, and may the app merge by itself? | Copy the change |
| Web address for the app | `seo.` on the agency domain |
| Monthly limit for DataForSEO | $10 |
| Where are the listings typed in? The design has no form for it | In Client Hub |
| Will clients ever see this? | No. One owner, one password |
