# SEO Team: handoff

A private web app where a small team of agents watches every client's Google data, suggests what to improve, and writes the drafts. It runs on your own VPS with Coolify.

## Start here

1. Make an empty private GitHub repo called `seo-team` and unzip this folder into it as `handoff/`.
2. Copy `handoff/CLAUDE.md` to the root of the repo.
3. Open the repo in Claude Code and paste this:

```
Read CLAUDE.md, handoff/build/BUILD_SPEC.md and handoff/design/DESIGN_SPEC.md.
Build milestone 1 only. Before you write code, give me your plan in 10 lines and
list anything that is unclear. When it is done, go through the milestone 1 part of
handoff/CHECKLIST.md and tell me which items pass, with proof.
```

4. One milestone at a time after that: "Build milestone 2", and so on.

## What is inside

| Path | What it is |
|---|---|
| `CLAUDE.md` | Rules the builder must always follow |
| `design/DESIGN_SPEC.md` | Every screen: layout, states, motion, words |
| `design/screens/` | 36 pictures of every page: desktop, phone and dark |
| `design/icons/` | The 18 line icons as SVG (the same paths are in `reference/components/Icon.tsx`) |
| `design/tokens.json`, `theme.css` | Light and dark colors, sizes and motion, ready for Tailwind v4 |
| `design/sample-data.json` | The made-up data from the design, for development |
| `design/prototype/` | The prototype's source, for exact values |
| `build/BUILD_SPEC.md` | How it works: Google, Claude, jobs, security, milestones |
| `build/schema.sql` | The database |
| `build/prompts/`, `schemas/` | What Claude is told, and the exact answer format |
| `reference/` | Working code for the hard parts, with tests |
| `CHECKLIST.md` | How to know each milestone is really done |

The clickable prototype: https://claude.ai/artifact/MLDPSN7LHzGN2xSLxAXFwT (press Play)

## What you need to prepare

| When | What | Where |
|---|---|---|
| Milestone 1 | Google Cloud project with an OAuth client (type: Desktop app). Turn on the Search Console, Analytics Data, Analytics Admin and PageSpeed Insights APIs. Publish the consent screen to Production, or access ends after 7 days | console.cloud.google.com |
| Milestone 1 | A **Domain** property in Search Console for each client, not `https://...` | search.google.com/search-console |
| Milestone 3 | A Claude token: run `claude setup-token` on your computer. It lasts one year | your terminal |
| Milestone 3 | A Discord webhook | Discord channel settings |
| Milestone 4 | A GitHub token that can open pull requests on the client repos only | github.com settings |
| Milestone 5 | A DataForSEO account, and each client's address | dataforseo.com |
| Milestone 6 | Manager access to each client's Google Business Profile, and the Client Hub repo open next to this one | business.google.com |

Put every secret in Coolify. Never in the repo, and never in a chat.

## Tips

- One screen per request: "Build Atlas from section 7 of the design spec. Use RankGrid."
- Compare before fixing. Give it your screenshot and the one from `design/screens/`, and ask for a list of differences in color, size, spacing and words before it changes anything.
- Quote numbers back: "The card radius is 22, yours is 16."

## What was and was not tested

- Tested: everything in `reference/` (type check and 22 tests), the database script, and the three answer formats.
- Not tested, because it needs your accounts: real calls to Google, DataForSEO, Client Hub and the Claude CLI. Check each API's current documentation when you build that part. Fix the calls, but do not change the design numbers or the safety rules.
