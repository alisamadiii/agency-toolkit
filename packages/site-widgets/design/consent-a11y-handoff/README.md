# Cookie consent + Accessibility widget — handoff

For Claude Code. Two small drop-in widgets for agency client websites (Astro sites). Apple look: system SF font, frosted glass, capsule buttons, iOS Settings-style lists and switches.

| File | What it is |
|---|---|
| `SPEC-cookie-consent.md` | Banner, preferences pop-up, after-choice state, storage, script blocking, Google Consent Mode |
| `SPEC-accessibility.md` | Launcher (circle or side tab), panel, every setting and exactly what it changes |
| `TOKENS.md` | Colors, sizes, radii, motion |
| `reference/consent.js` | Reference logic: storage, Consent Mode v2, unblocking scripts by category |
| `reference/a11y.css` + `reference/a11y.js` | Reference CSS classes + logic for every accessibility setting |
| `screens/` | 01–07 cookie consent, 10–17 accessibility |
| `prototype/` | Clickable prototypes (open in a browser; resize narrower than 600px for phone) |
| `CHECKLIST.md` | Acceptance checklist |

## Build it as
- One package/folder: `src/components/consent/` and `src/components/a11y/` (Astro component + one small vanilla JS file each, no framework, no dependencies).
- Per-client settings in the site config (`_site.json`): `accent`, `theme` (light/dark/auto), `consent.position` (center/left), `a11y.launcher` (circle-right / circle-left / side-tab), privacy + cookie policy URLs, accessibility statement URL, which cookie categories the site actually uses (hide unused ones).

## CLAUDE.md snippet
```md
## Cookie consent + accessibility widget
- Design source: design/consent-a11y-handoff/. Match screens/ closely; read both SPEC files first.
- No tracking script may run before consent: load them as <script type="text/plain" data-consent="analytics|marketing|functional">.
- Google tags: set Consent Mode v2 defaults to denied before gtag loads; update on choice (reference/consent.js).
- Reject All must be as easy and as visible as Accept All (same size, same row).
- The cookie button (bottom-left) and the accessibility launcher must never overlap.
- Accessibility settings are classes on <html>; persist in localStorage; never change the site's own markup.
- Do not claim "ADA compliant" anywhere in the widget.
- Panels: role="dialog", focus trapped, Esc closes, focus returns to the launcher.
```
