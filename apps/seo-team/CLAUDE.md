# SEO Team

Private app for one owner. Agents read each client's Google data every morning, suggest improvements and write drafts. The owner approves everything.

Specs: `handoff/build/BUILD_SPEC.md` (how it works) and `handoff/design/DESIGN_SPEC.md` (how it looks). Read the section for a part before touching it. If the two disagree with the prototype, the specs win.

## Never
- Never publish, merge or change a client website without the owner's click in Drafts.
- Never let Claude write to a Google Business Profile. Every prompt in `prompts/` and `handoff/build/prompts/` says so, and a test checks it. Claude has no tools; profile changes are for the owner to make by hand.
- Never call Claude without `askLogged` (`src/worker/ai-log.ts`): every call is logged with its input, answer and outcome, and shows on the client's Log page.
- Never give Claude tools, secrets or a project folder. Use `askClaude` as it is. Never add `--bare`: it ignores the plan token.
- Never show a number that is not from Google, DataForSEO or our own check. No estimates, no invented trends, no sample data in production.
- Never change a Google Business Profile. Google has no read-only permission for it, so our code must send GET requests only (`src/worker/google/business.ts`).
- Never let one client's failure stop the others.
- Never print or log a token, cookie or webhook address.

## Design
- Use the tokens in `theme.css`. No new colors, sizes or shadows.
- Emoji are for the team and the app only. Clients show their own logo or just their name. No initials, no placeholder tile.
- This is not a chat. Agents have pages with data.
- Reuse `LineChart`, `RankGrid`, `Select`, `Switch`, `Segmented`, `ClientLogo`, `Emoji` and `lib/listings.ts`. Do not rebuild them, swap in a chart library, or "simplify" them.
- Every animation has a reduced-motion version. Nothing bounces.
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
