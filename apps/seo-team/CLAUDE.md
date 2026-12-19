# SEO Team

Private app for one owner. Agents read each client's Google data every morning, suggest improvements and write drafts. The owner approves everything.

Specs: `handoff/build/BUILD_SPEC.md` (how it works) and `handoff/design/DESIGN_SPEC.md` (how it looks). Read the section for a part before touching it. If the two disagree with the prototype, the specs win.

## Never
- Never publish, merge or change a client website without the owner's click in Drafts.
- Never give Claude tools, secrets or a project folder. Claude is called through the API in `askClaude` (`ANTHROPIC_API_KEY`): no tools, the answer held to the schema by structured output, only the data we pass, and the key goes only in the header. This replaces the handoff's CLI setup (BUILD_SPEC M3) on purpose.
- Never show a number that is not from Google, DataForSEO or our own check. No estimates, no invented trends, no sample data in production.
- Never let Claude write to a Google Business Profile. Every prompt in `prompts/` and `handoff/build/prompts/` says so, and a test checks it. Claude has no tools; profile changes are for the owner to make by hand.
- Never call Claude without `askLogged` (`src/worker/ai-log.ts`): every call is logged with its input, answer and outcome.
- Never change a Google Business Profile. Google has no read-only permission for it, so our code must send GET requests only (`src/worker/google/business.ts`).
- Never let one client's failure stop the others.
- Never print or log a token, cookie or webhook address.

## Design
- Use the tokens in `theme.css`. No new colors, sizes or shadows. Light and dark must both work: never hard-code a color.
- A calm, dense work tool, like Linear: 14px text, hairline borders, 16px line icons from `Icon`. No emoji anywhere.
- Clients show their own logo or just their name. No initials, no placeholder tile.
- Coral is rare: the primary button, the open tab line, the chart, the ring. Text on coral is dark ink, never white.
- This is not a chat. The team is tabs on each client, with data.
- Reuse `LineChart`, `RankGrid`, `Select`, `Switch`, `Segmented`, `ClientLogo`, `Icon`, `lib/listings.ts` and `lib/month.ts`. Do not rebuild them, swap in a chart library, or "simplify" them.
- Every animation has a reduced-motion version. Nothing bounces, nothing scales on press.
- Color never carries meaning alone: keep the word or sign beside it (✓ ! ✕ ↑ ↓).
- Plain words in the interface: "Seen", not "Impressions". Copy the words from the design spec.

## Code
- TypeScript strict, Next.js App Router, Tailwind v4, Postgres, Vitest.
- Anything with a rule (status, dates, averages, ranks) lives in `lib/` with a test.
- Text from websites, searches and Claude is untrusted. Render it as text. Clean Markdown before it becomes HTML.
- When a milestone is done, go through `handoff/CHECKLIST.md` and say which items pass, with proof.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
