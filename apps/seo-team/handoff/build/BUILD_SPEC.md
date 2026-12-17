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

## 7. Drafts and publishing

Approve or Write a draft adds a job. Claude writes the draft, and the page shows "Preparing a draft" until it is ready.

**Publish to website** means a pull request, and it is the only thing that changes a client site:
1. The client has `repo` set. The worker makes a branch and changes only the files the draft needs.
2. It opens a pull request with the before and after. When the checks pass, it merges, because the owner already pressed Publish on this exact draft.
3. It then reads the live page. "Published" appears only when the change is really there, within 15 minutes. If not, show "failed" with the reason.

For finding the right file in a repo, start with the simple cases: a title, a description, a `noindex` tag, or a new Markdown post. If the worker cannot find exactly one place to change, it stops and offers **Copy the change**. No guessing.

With no repo (Wix, Shopify, Google profile changes): **Copy the change** and "Mark as done".

Undo after publishing opens a pull request that reverts it. It is not instant, so say "Undoing" until it is live.

## 8. Milestones

Deploy at the end of each one. Each is useful alone.

1. **Real numbers.** Repo, containers, database, sign-in, Google connect, Add a client, collecting, Dashboard, Sunny, Scout and Pulse. No Claude yet.
2. **Looks right.** Every page and state from the design spec, on phone too, compared with `design/screens/`.
3. **The team thinks.** Fixer's checks, the daily Claude run, suggestions, Discord, Settings.
4. **The team writes.** Approve, Penny, Drafts, change requests, publishing by pull request.
5. **Atlas.** Local searches, the map, rivals, weekly blogs.

## 9. Decisions to confirm with the owner

| Question | Until then |
|---|---|
| Which client sites are in GitHub, and may the app merge by itself? | Copy the change |
| Web address for the app | `seo.` on the agency domain |
| Monthly limit for DataForSEO | $10 |
| Will clients ever see this? | No. One owner, one password |
