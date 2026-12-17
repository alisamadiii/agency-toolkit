# SEO Team

Private app for one owner. Agents read each client's Google data every morning, suggest improvements and write drafts. The owner approves everything.

Specs: `handoff/build/BUILD_SPEC.md` (how it works) and `handoff/design/DESIGN_SPEC.md` (how it looks). Read the section for a part before touching it. If the two disagree with the prototype, the specs win.

## Never
- Never publish, merge or change a client website without the owner's click in Drafts.
- Never give Claude tools, secrets or a project folder. Use `askClaude` as it is. Never add `--bare`: it ignores the plan token.
- Never show a number that is not from Google, DataForSEO or our own check. No estimates, no invented trends, no sample data in production.
- Never change a Google Business Profile. Google has no read-only permission for it, so our code must send GET requests only.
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
