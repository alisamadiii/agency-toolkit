# Cookie consent

Screens 01–07. Prototype `prototype/cookie-consent.html`.

## 1. Banner (first visit, no stored choice)
- Floating card, bottom center: `width: min(780px, 100% - 48px)`, 24px from bottom, radius 22, padding 18/18/18/22, frosted glass (light `rgba(255,255,255,.78)`, dark `rgba(30,30,32,.74)`, `backdrop-filter: blur(30px) saturate(180%)`), hairline `0 0 0 .5px` + shadow `0 20px 50px rgba(0,0,0,.14)` (dark .5).
- Option `position: left`: 400px wide card in the bottom-left corner, text on top, buttons below (screen 03).
- Content: 36px icon tile (cookie, accent at 10% tint) · title **We value your privacy** (15/600) · body 13px secondary: "We use cookies to run this site, see how it's used and improve your visit. Choose what you're comfortable with." + **Privacy Policy** link (accent).
- Buttons (44px capsules, 15/600): **Manage** (text button, accent) · **Reject All** (gray fill `rgba(120,120,128,.12)`) · **Accept All** (accent fill). Reject and Accept are the same size and side by side.
- Enters with a 0.45s rise; none under prefers-reduced-motion.
- Do not block the page (no scrim) and do not auto-accept on scroll.

## 2. Preferences pop-up ("Manage", or the cookie button later)
- Desktop: centered sheet 560px, radius 22, background `#F2F2F7` (dark `#1C1C1E`), scrim `rgba(0,0,0,.32)` (dark .55).
- Header: **Cookie Preferences** (22/700) + "Choose which cookies this site can use. You can change this anytime from Cookie Settings at the bottom of the page." + 30px round close.
- Grouped inset list (white cells radius 12, dark `#2C2C2E`), one row per category with a 30px colored icon square, title (16/600), one-line description:
  | Category | Icon color | Default | Description |
  |---|---|---|---|
  | Strictly Necessary | gray #8E8E93 | **Always On** (text, no switch) | Keep the site secure, remember your cart and your cookie choice. |
  | Functional | blue #0A84FF | off | Remember things like your language and store location. |
  | Analytics | orange #FF9F0A | off | Help us see which pages people visit so we can make the site better. |
  | Marketing | pink #FF375F | off | Show you relevant offers on other sites and measure our ads. |
- Switch: iOS 51×31, on = #34C759, off = `rgba(120,120,128,.16)` (dark .36), white 27px knob. `role="switch"` + `aria-checked`.
- Note under the list + **Cookie Policy** link.
- Footer: **Reject All** (gray, left) · **Accept All** (accent 10% tint, accent text) · **Save Choices** (accent fill).
- Hide categories the client site doesn't use (config).

## 3. After a choice
- Toast at bottom center for ~2.5s: green check + "All cookies allowed" / "Only necessary cookies" / "Preferences saved".
- A 44px round frosted **cookie button** stays bottom-left (20px) to reopen preferences (required: withdrawing consent must be as easy as giving it). `aria-label="Cookie settings"`.

## 4. Phone (≤ 600px container)
- Banner: full width minus 10px margins, text on top, buttons stacked full width 50px tall: **Accept All**, **Reject All**, **Manage** (text) — screen 05.
- Preferences: bottom sheet, radius 22 top, grab handle, max-height 92%, footer buttons stacked: Save Choices, Accept All, Reject All.

## 5. Logic (reference/consent.js)
- Store `{ v: 1, necessary: true, functional, analytics, marketing, at: ISODate }` in `localStorage["consent"]` (or a first-party cookie if the server needs it). Re-ask after 12 months or when `v` changes.
- Scripts that need consent are written as `<script type="text/plain" data-consent="analytics" src="…">`; on consent the script is re-created with `type="text/javascript"`.
- Google tags: Consent Mode v2 `default` = denied before gtag loads, then `update` from the stored choice.
- Withdrawing consent: update Consent Mode to denied and stop loading those scripts on the next page view (already-loaded scripts can't be unloaded).
- Fire `window.dispatchEvent(new CustomEvent('consent:change', { detail }))` so site code can react.

## Accent
Per client. Text on the accent button: white when contrast with white ≥ 3:1, otherwise ink #1D1D1F. Accent used as text in dark mode: mix 35% toward white.
