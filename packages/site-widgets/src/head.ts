// Runs in <head> before first paint: Consent Mode v2 defaults (before any Google tag)
// and saved accessibility settings (no flash of the unadjusted page).
import { PAGE_CSS } from "./a11y/page-css";
import { KEY as A11Y_KEY, SIZES } from "./a11y/state";
import type { Config } from "./index";

interface HeadOpts {
  /** consent storage key, version, max age days (omitted = consent off) */
  c?: [string, number, number];
  /** a11y storage key, page CSS, sizes (omitted = a11y off) */
  a?: [string, string, number[]];
}

/* eslint-disable */
// Self-contained: serialized with Function#toString, so no imports or outer variables inside.
function runtime(o: HeadOpts) {
  var w = window as any, d = document, h = d.documentElement, D = "denied";
  var read = function (k: string) {
    try {
      return JSON.parse(localStorage.getItem(k) || "null");
    } catch (e) {}
  };
  if (o.c) {
    w.dataLayer = w.dataLayer || [];
    w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
    w.gtag("consent", "default", {
      ad_storage: D, ad_user_data: D, ad_personalization: D, analytics_storage: D,
      functionality_storage: D, personalization_storage: D, security_storage: "granted", wait_for_update: 500,
    });
    var c = read(o.c[0]);
    if (c && c.v === o.c[1] && Date.now() - Date.parse(c.at) < o.c[2] * 864e5) {
      var g = function (x: boolean) { return x ? "granted" : D; };
      w.gtag("consent", "update", {
        analytics_storage: g(c.analytics), ad_storage: g(c.marketing), ad_user_data: g(c.marketing),
        ad_personalization: g(c.marketing), functionality_storage: g(c.functional), personalization_storage: g(c.functional),
      });
    }
  }
  if (o.a) {
    var s = read(o.a[0]);
    if (!s && w.matchMedia("(prefers-reduced-motion: reduce)").matches) s = { still: 1 };
    if (!s) return;
    var st = d.createElement("style");
    st.id = "sw-a11y";
    st.textContent = o.a[1];
    d.head.appendChild(st);
    "read space noimg text still links heads".split(" ").forEach(function (k) {
      if (s[k]) h.classList.add("a11y-" + k);
    });
    if (s.color && s.color != "default") h.classList.add("a11y-" + s.color);
    if (s.size > 0) {
      h.classList.add("a11y-size");
      h.style.setProperty("--a11y-scale", String(o.a[2][s.size]));
    }
  }
}

function opts(cfg: Config = {}): HeadOpts {
  const o: HeadOpts = {};
  const c = cfg.consent;
  if (c !== false) o.c = [c?.storageKey || "consent", c?.version ?? 1, c?.maxAgeDays ?? 365];
  if (cfg.a11y !== false) o.a = [A11Y_KEY, PAGE_CSS, SIZES];
  return o;
}

/** Inline this in <head>, before any Google tag. Returns script source (no <script> tag). */
export function headScript(cfg?: Config) {
  return `(${runtime})(${JSON.stringify(opts(cfg)).replace(/</g, "\\u003c")})`;
}

/** Same as headScript, run directly (CDN build loaded synchronously in <head>). */
export function runHead(cfg?: Config) {
  runtime(opts(cfg));
}
