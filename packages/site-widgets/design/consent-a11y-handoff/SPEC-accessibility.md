# Accessibility widget

Screens 10–17. Prototype `prototype/accessibility-widget.html` (every switch works on the sample page).

## Launcher (config)
- **circle-right** (default): 56px accent circle, white accessibility icon (28px), bottom-right 20px, shadow `0 10px 28px rgba(0,0,0,.25)`.
- **circle-left**: same, bottom-left, placed **76px** from the bottom so it sits above the cookie button.
- **side-tab**: attached to the right edge, `top: 100px`, 56px tall, radius `14px 0 0 14px`, small ◂ chevron + icon (screen 11).
- A 10–14px green (#34C759) dot with white ring shows while any setting is active.
- `aria-label="Accessibility settings"`, `aria-expanded`.

## Panel
- Desktop: floats right, 16px from top/right/bottom, 380px wide, radius 22, background #F2F2F7, slides in from the right (0.35s; none with reduced motion). Phone: bottom sheet, max-height 88%, grab handle.
- Header: 34px accent icon tile · **Accessibility** (22/700) · round close.
- Sections (iOS grouped style: uppercase 13px gray label, white cells radius 12, 0.5px separators):
  1. **Quick profiles** — 2×2 tiles (icon square, name, one-line description). Selected = accent fill, white text. Picking one resets everything else, then applies:
     | Profile | Applies |
     |---|---|
     | Low vision | text 130%, high contrast, highlight links |
     | Dyslexia | readable font, more spacing |
     | Focus | reading mask, pause animations |
     | Less motion | pause animations |
     Changing any single setting afterwards un-selects the profile.
  2. **Text** — Text size stepper `A− 100% A+` (100 / 115 / 130 / 150 / 175%) · Readable font (switch) · More spacing (switch).
  3. **Colour** — segmented: Default · Dark · High · Mono.
  4. **Content** — Hide images · Text only · Pause animations.
  5. **Reading** — Highlight links · Highlight headings · Reading guide · Reading mask.
  - Footer: **Reset all settings** (red text, white cell) + **Accessibility statement** link.

## What each setting does (classes on `<html>`, reference/a11y.css)
| Setting | Class | Effect |
|---|---|---|
| Text size | `--a11y-scale` on `html` | `font-size: calc(100% * var(--a11y-scale))`. The site must use rem. (Prototype uses zoom only for the demo.) |
| Readable font | `a11y-read` | Atkinson Hyperlegible (self-host it) on everything except the widget |
| More spacing | `a11y-space` | letter-spacing .05em, word-spacing .12em, line-height 1.75 |
| Dark | `a11y-dark` | `filter: invert(.93) hue-rotate(180deg)` on the page; images/video re-inverted |
| High contrast | `a11y-high` | black background, white text, yellow underlined links, white borders |
| Mono | `a11y-mono` | `filter: grayscale(1)` |
| Hide images | `a11y-noimg` | images hidden; each replaced by a dashed box with "Image: {alt}" (decorative/empty alt → nothing) |
| Text only | `a11y-text` | images + decoration hidden, backgrounds removed, one readable column max 680px |
| Pause animations | `a11y-still` | animation/transition none, pause videos/GIF autoplay where possible |
| Highlight links | `a11y-links` | underline + yellow #FFF3B0 background + 2px outline (in high contrast: yellow bg, black text) |
| Highlight headings | `a11y-heads` | 3px dashed outline on h1–h6 |
| Reading guide | — | 10px yellow bar following the pointer (pointer-events none) |
| Reading mask | — | dim (`rgba(0,0,0,.55)`) everything except a 120px strip around the pointer |

- The widget itself never gets these classes' effects (scope selectors to `body > :not(#a11y-root)`).
- Save in `localStorage["a11y"]`, apply before first paint (tiny inline script in `<head>`) to avoid a flash.
- Respect the OS: if `prefers-reduced-motion` is on, start with Pause animations on.

## Honest copy
Never say "ADA compliant". The statement link goes to the client's accessibility statement page. The widget helps visitors; real accessibility still comes from the site itself (alt text, headings, contrast, labels, keyboard).
