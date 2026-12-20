# SEO Team

A private web app for one owner. Every morning it reads each client's Google Search Console and Analytics data, and shows it on a dashboard and one page per agent. Later milestones add suggestions written by Claude, drafts, publishing and local rankings.

The full brief lives in [`handoff/`](handoff): `build/BUILD_SPEC.md` (how it works), `design/DESIGN_SPEC.md` (how it looks), `CHECKLIST.md` (how to know a milestone is done).

**Built so far: milestones 1 and 2.** Sign-in, Google connect, Add a client, the morning collector, and every page and state from the design spec: Dashboard, Drafts, Settings, Sunny, Scout, Pulse, Atlas, Penny and Fixer. Approve, Not now, Write a draft and Ask for a change queue their jobs; the worker that writes drafts and publishes comes in milestones 3 and 4.

## How it runs

Two containers from one image, plus Postgres:

| Container | Has | Does |
|---|---|---|
| `web` (`ROLE=web`) | `DATABASE_URL`, `SESSION_SECRET` | The pages. Never calls Google. |
| `worker` (`ROLE=worker`) | `DATABASE_URL`, Google, `GITHUB_TOKEN`, `ANTHROPIC_API_KEY`, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`, `DISCORD_WEBHOOK_URL` | Runs migrations, then the morning schedule and the jobs the web app adds. Calls Claude through the API. AI answers and Backlinks from DataForSEO once a week, on the local-rankings day (`DATAFORSEO_BASE` = sandbox only for local testing). |

The worker starts collecting 90 minutes before the report time (Settings, default 7:00 AM New York), 3 clients at a time. One line in `runs` per client and day means a restart never repeats finished work, and one client's failure never stops the others.

## Google access

`pnpm google:connect` asks for Search Console (`webmasters`) and Analytics read-only (`analytics.readonly`).
The Search Console scope is the full one, not `.readonly`, only so Scout's **Resubmit sitemap** button can send a
sitemap to Google (the handoff spec had read-only; the owner chose this). The app never adds, removes or changes a
property, a user or a setting. Everything else it does with Google is reading.

## Website changes

Link a client to its GitHub repo on Sunny. Every morning the worker reads new commits on the default branch (read-only token), and each change day shows as a numbered marker under the charts on Sunny, Scout and Pulse. Claude reads the day's code changes (as data, with no tools) and says in plain words what a visitor or Google would notice. Whether it helped is never Claude's call: it compares the same number of days before and after (14, else 7) and says Better, Worse, About the same, or Too early.

## Deploy on Coolify

1. New resource → Docker Compose → this repo, base directory `apps/seo-team`, file `coolify.compose.yml`.
2. On your computer, connect Google once (OAuth client type **Desktop app**, consent screen published to Production):
   ```bash
   cd apps/seo-team && pnpm install
   pnpm google:connect   # reads GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from .env.local, saves the token there
   ```
   Copy `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REFRESH_TOKEN` from `.env.local` to the **worker** in Coolify.
3. Deploy, then set the password from the worker's terminal: `pnpm set-password`.
4. Sign in, press **Add client**, pick a website. Use a **Domain** property in Search Console, not `https://...`.

## Local development

```bash
cp .env.example .env.local                      # fill SESSION_SECRET
docker compose -f docker-compose.dev.yml up -d  # Postgres on 5436
pnpm install && pnpm db:migrate
pnpm google:connect                             # once: saves the Google token in .env.local
pnpm set-password
pnpm dev                                        # http://localhost:3400
pnpm worker                                     # reads Google every morning, and runs Add client
```

`docker compose up --build` runs the whole stack on http://localhost:3401.

| Command | |
|---|---|
| `pnpm test` | Rules in `src/lib` plus collector tests against Postgres (`TEST_DATABASE_URL`, default `seo_team_test` on 5436) |
| `pnpm typecheck`, `pnpm lint` | |
| `pnpm collect:now [--force]` | Collect every client once for today |

## Where things are

| Path | |
|---|---|
| `src/lib/` | Every rule with a test: periods, averages, status, words, sources, sign-in lock, schedule |
| `src/worker/` | Google calls, collector, logo finder, jobs, morning schedule |
| `src/app/` | Pages. `(app)/clients/[id]/[agent]` is Sunny, Scout, Pulse and the later agents |
| `src/components/` | `LineChart`, `RankGrid` and `controls` come from the handoff unchanged |
| `src/db/schema.ts` | Mirrors `handoff/build/schema.sql`. Additions are marked "Added" |
