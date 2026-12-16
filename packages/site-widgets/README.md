# site-widgets

A cookie consent banner and an accessibility widget for client websites. They're light and have zero dependencies, and they work with Astro, Vite, React, Next.js or plain HTML.

- **Size:** about 8 KB gzip on page load for both widgets (measured in an Astro build). The preferences sheet (1.9 KB) and the accessibility panel (2.2 KB) download only when someone opens them. The CDN build is 11 KB with everything included.
- **Cookie consent:** Reject All is as easy as Accept All. Tracking scripts stay blocked until the visitor consents. Supports Google Consent Mode v2. A choice is stored with a version number and asked again after 12 months.
- **Accessibility widget:** quick profiles, text size, readable font, spacing, colour modes, hide images, text only, pause animations, link and heading highlights, reading guide and reading mask. Settings are saved and applied before the first paint, so there's no flash.
- Apple-style design (frosted glass, capsule buttons, iOS-style switches), light and dark themes, a brand accent per client, and a phone bottom-sheet layout.
- Both widgets render inside a Shadow DOM, so site CSS can't break them and accessibility filters never change them.

Design source: [`design/consent-a11y-handoff/`](design/consent-a11y-handoff/README.md).

## Install

```sh
npm i site-widgets
```

### Astro

```js
// astro.config.mjs
import siteWidgets from "site-widgets/astro";

export default defineConfig({
  integrations: [
    siteWidgets({
      accent: "#0071E3",
      consent: { privacyUrl: "/privacy", cookiePolicyUrl: "/cookies", categories: ["analytics", "marketing"] },
      a11y: { launcher: "circle-right", statementUrl: "/accessibility" },
    }),
  ],
});
```

The integration adds the head script and starts both widgets on every page. It works with `<ClientRouter />` and keeps widgets and settings across page swaps. To keep per-client settings in `_site.json`, import it in the config and pass `siteWidgets(site.widgets)`.

### Next.js (App Router)

```tsx
// app/layout.tsx
import { SiteWidgets, SiteWidgetsHead } from "site-widgets/next";

const widgets = { accent: "#0071E3", consent: { privacyUrl: "/privacy" } };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head><SiteWidgetsHead {...widgets} /></head>
      <body>{children}<SiteWidgets {...widgets} /></body>
    </html>
  );
}
```

`SiteWidgetsHead` is a server component and must come before any Google tag.

### React / Vite

```tsx
import { SiteWidgets, ConsentGate, useConsent, openPreferences } from "site-widgets/react";

<SiteWidgets accent="#0071E3" consent={{ privacyUrl: "/privacy" }} />

<ConsentGate category="marketing" fallback={<button onClick={openPreferences}>Allow cookies to watch</button>}>
  <YouTubeEmbed />
</ConsentGate>
```

For no flash and correct Consent Mode on the first page view, also add the head script to `index.html` (see Plain HTML).

### Plain HTML / CDN

```html
<head>
  <script src="https://cdn.jsdelivr.net/npm/site-widgets@0.1.0/dist/site-widgets.iife.js"></script>
  <script>
    const widgets = { accent: "#0071E3", consent: { privacyUrl: "/privacy" } };
    SiteWidgets.runHead(widgets);                    // before any Google tag
    addEventListener("DOMContentLoaded", () => SiteWidgets.init(widgets));
  </script>
</head>
```

With a bundler, use `import { init, headScript } from "site-widgets"`. `headScript(config)` returns the source of the inline head script.

## Blocking scripts until consent

Change the script's `type` and add the category:

```html
<script type="text/plain" data-consent="analytics" src="https://www.googletagmanager.com/gtag/js?id=G-XXXX"></script>
<script type="text/plain" data-consent="analytics">
  gtag("js", new Date()); gtag("config", "G-XXXX");
</script>
<script type="text/plain" data-consent="marketing">/* Meta Pixel */</script>
<iframe data-consent="marketing" data-src="https://www.youtube.com/embed/…"></iframe>
```

Each one runs, or its iframe loads, once the visitor allows that category. Google tags also get Consent Mode v2: everything starts `denied` (except `security_storage`) and an `update` is sent after each choice. Returning visitors get their stored choice in the head script, before any tag loads.

Withdrawing consent updates Consent Mode right away. Scripts that already ran keep running until the next page load, because a running script can't be unloaded.

## Config

| Key | Default | |
|---|---|---|
| `accent` | `#0071E3` | Brand colour. Button text switches between white and ink for 3:1 contrast. |
| `theme` | `auto` | `light`, `dark` or `auto` (follows the visitor's OS). |
| `consent` | on | `false` turns the banner off. |
| `consent.position` | `center` | `center` or `left` (400px card in the bottom-left). |
| `consent.categories` | all | Categories the site uses (`functional`, `analytics`, `marketing`). Others are hidden. |
| `consent.privacyUrl` / `cookiePolicyUrl` | | Links in the banner and the preferences sheet. |
| `consent.version` | `1` | Increase it to ask everyone again. |
| `consent.maxAgeDays` | `365` | Asks again after this many days. |
| `consent.cookieButton` | `true` | Floating button that reopens preferences. Set it to `false` only if the footer links to `openPreferences()`. |
| `consent.storageKey` | `consent` | localStorage key. |
| `a11y` | on | `false` turns the widget off. |
| `a11y.launcher` | `circle-right` | `circle-right`, `circle-left` (sits above the cookie button) or `side-tab`. |
| `a11y.statementUrl` | | Link to the site's accessibility statement. |
| `a11y.fontUrl` | jsDelivr Fontsource | Stylesheet for Atkinson Hyperlegible, loaded only when Readable font is on. Point it at a self-hosted copy to avoid the third-party request, or set `false` to use the system fallback. |
| `consent.text` / `a11y.text` | English | Override any label (see `src/consent/text.ts`, `src/a11y/text.ts`). |

## API

```ts
import {
  init, destroy, remount,
  openPreferences, acceptAll, rejectAll, readConsent, hasConsent, onConsentChange,
  openA11y, setA11y, getA11y,
} from "site-widgets";

onConsentChange((c) => c.analytics && startAnalytics());
// also: window.addEventListener("consent:change", e => e.detail)
```

## Accessibility widget: honest copy

The widget lets visitors adjust how the site looks. It does **not** make a site WCAG or ADA compliant, and it must never be sold or described that way. Real accessibility comes from the site itself: alt text, headings, contrast, labels and keyboard support. Text size scales `rem`, so sites should size their text in `rem`.

## Development

```sh
pnpm install
pnpm test        # vitest + happy-dom
pnpm build       # dist/ (ESM, d.ts, IIFE)
pnpm size        # gzip report
```

Examples: `examples/vanilla` (open with any static server from the package root), `examples/astro`, and `examples/next`.
