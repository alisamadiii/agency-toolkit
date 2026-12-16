import { css, shadow } from "../shared/host";
import { el, esc, icon } from "../shared/dom";
import type { BaseConfig } from "../shared/types";
import { CATEGORIES, applyConsent, readConsent, saveConsent, type Category, type Choice, type Consent, type StoreOptions } from "./store";
import { TEXT, type ConsentText } from "./text";

export * from "./store";
export type { ConsentText };

export interface ConsentConfig extends BaseConfig, StoreOptions {
  /** Banner placement. */
  position?: "center" | "left";
  /** Categories the site actually uses; others are hidden. Default: all. */
  categories?: Category[];
  privacyUrl?: string;
  cookiePolicyUrl?: string;
  /** Floating button to reopen preferences. Set false if the footer links to `openPreferences()`. */
  cookieButton?: boolean;
  text?: Partial<ConsentText>;
}

export const COOKIE = icon(
  '<path d="M12 3a9 9 0 1 0 9 9 3 3 0 0 1-3.5-3A3 3 0 0 1 14 5.5 3 3 0 0 1 12 3z"/><circle cx="8.5" cy="10.5" r="1" fill="currentColor" stroke="none"/><circle cx="14" cy="15" r="1" fill="currentColor" stroke="none"/><circle cx="9" cy="16" r="1" fill="currentColor" stroke="none"/>',
  20,
  1.8,
);

const CSS = `.bn{z-index:1;position:fixed;left:50%;bottom:24px;transform:translateX(-50%);width:min(780px,calc(100% - 48px));border-radius:22px;padding:18px 18px 18px 22px;animation:up .45s cubic-bezier(.2,.8,.2,1) both}
.bn.l{left:24px;transform:none;width:400px;animation-name:upl}
.br{display:flex;align-items:center;gap:20px}.l .br{flex-direction:column;align-items:stretch;gap:16px}
.bt{display:flex;gap:14px;align-items:flex-start;flex:1;min-width:0}
.bi{width:36px;height:36px;border-radius:10px;background:var(--tint);color:var(--atx)}
.bc{display:flex;flex-direction:column;gap:3px}.bc b{font-size:15px;letter-spacing:-.01em}.bc .sub{line-height:1.45}
.ba{display:flex;gap:8px;align-items:center;flex:none}.l .ba{flex-wrap:wrap}.l .ba .cap{flex:1 1 0}
.ts{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);height:44px;padding:0 18px 0 14px;border-radius:22px;display:flex;align-items:center;gap:8px;font-size:14px;font-weight:500;white-space:nowrap;box-shadow:0 0 0 .5px var(--hair),0 10px 30px rgba(0,0,0,.15);transition:opacity .3s}
.ok{width:22px;height:22px;border-radius:11px;background:#34C759;color:#fff}
.ck{position:fixed;left:20px;bottom:20px;width:44px;height:44px;border-radius:22px;color:var(--tx);box-shadow:0 0 0 .5px var(--hair),0 8px 24px rgba(0,0,0,.14)}
@keyframes up{from{opacity:0;transform:translate(-50%,16px)}}@keyframes upl{from{opacity:0;transform:translateY(16px)}}
@media (max-width:600px){.bn,.bn.l{left:10px;right:10px;bottom:10px;width:auto;transform:none;animation:none}.br{flex-direction:column;align-items:stretch;gap:16px}.ba{flex-direction:column-reverse;align-items:stretch}.ba .cap{width:100%;height:50px;border-radius:25px;font-size:17px}.ba .txt{height:40px}}`;

let cfg: ConsentConfig = {};
let t: ConsentText = TEXT;
let root: ShadowRoot | undefined;
let banner: HTMLElement | undefined;
let button: HTMLElement | undefined;

export const categories = () => cfg.categories || CATEGORIES;
export const text = () => t;
export const config = () => cfg;

/** Show the banner on first visit, otherwise apply the stored choice. */
export function initConsent(config: ConsentConfig = {}) {
  cfg = config;
  t = { ...TEXT, ...config.text };
  root = shadow(config);
  css("consent", CSS);
  const c = readConsent(cfg);
  if (c) {
    applyConsent(c);
    showButton();
  } else showBanner();
}

/** Ask again (e.g. from a "Cookie settings" footer link). */
export async function openPreferences() {
  (await import("./prefs")).openSheet();
}

/** Save a choice from code and update the UI like a button press would. */
export function choose(choice: Choice, toast = t.toastSaved) {
  const c = saveConsent(choice, cfg);
  root?.querySelector(".scr")?.parentElement!.remove();
  banner?.remove();
  banner = undefined;
  showButton();
  showToast(toast);
  return c;
}

export const acceptAll = () => choose({ functional: true, analytics: true, marketing: true }, t.toastAll);
export const rejectAll = () => choose({}, t.toastNone);

function showBanner() {
  banner = el(`<section class="bn glass${cfg.position === "left" ? " l" : ""}" role="region" aria-label="${esc(t.title)}"><div class="br">
<span class="bt"><span class="bi ico">${COOKIE}</span><span class="bc"><b>${esc(t.title)}</b><span class="sub">${esc(t.body)}${
    cfg.privacyUrl ? ` <a href="${esc(cfg.privacyUrl)}">${esc(t.privacy)}</a>` : ""
  }</span></span></span>
<span class="ba"><button class="cap txt" data-a="m">${esc(t.manage)}</button><button class="cap gray" data-a="r">${esc(t.reject)}</button><button class="cap pri" data-a="a">${esc(t.accept)}</button></span>
</div></section>`);
  banner.onclick = (e) => {
    const a = (e.target as HTMLElement).closest("button")?.dataset.a;
    if (a === "a") acceptAll();
    else if (a === "r") rejectAll();
    else if (a === "m") openPreferences();
  };
  root!.appendChild(banner);
}

function showButton() {
  if (button || cfg.cookieButton === false) return;
  button = el(`<button class="ck glass ico" aria-label="${esc(t.settings)}" title="${esc(t.settings)}">${COOKIE}</button>`);
  button.onclick = openPreferences;
  root!.appendChild(button);
}

function showToast(msg: string) {
  const ts = el(`<div class="ts glass" role="status"><span class="ok ico">${icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 13, 3)}</span>${esc(msg)}</div>`);
  root!.appendChild(ts);
  setTimeout(() => {
    ts.style.opacity = "0";
    setTimeout(() => ts.remove(), 300);
  }, 2500);
}

export function destroyConsent() {
  banner?.remove();
  button?.remove();
  banner = button = root = undefined;
}

export type { Consent };
