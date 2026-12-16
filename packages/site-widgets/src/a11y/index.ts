import { css, shadow } from "../shared/host";
import { el, esc, icon } from "../shared/dom";
import type { BaseConfig } from "../shared/types";
import { apply, isActive, load, pageStyle, save, type A11yState } from "./state";
import { A11Y_TEXT, type A11yText } from "./text";

export * from "./state";
export type { A11yText };

export interface A11yConfig extends BaseConfig {
  /** circle-right (default), circle-left (sits above the cookie button) or side-tab. */
  launcher?: "circle-right" | "circle-left" | "side-tab";
  /** Link to the site's accessibility statement page. */
  statementUrl?: string;
  /** Stylesheet with Atkinson Hyperlegible, loaded only when Readable font is on. Self-host it if you prefer; false = system fallback. */
  fontUrl?: string | false;
  text?: Partial<A11yText>;
}

export const PERSON = (size: number) =>
  icon('<circle cx="12" cy="4.6" r="1.9" fill="currentColor" stroke="none"/><path d="M4.5 8.6 12 10l7.5-1.4M12 10v4.6M12 14.6 8.8 21M12 14.6 15.2 21"/>', size);

const FONT = "https://cdn.jsdelivr.net/npm/@fontsource/atkinson-hyperlegible@5.1.1/index.min.css";

const CSS = `.ln{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border-radius:28px;background:var(--a);color:var(--on);box-shadow:0 10px 28px rgba(0,0,0,.25);display:inline-flex;align-items:center;justify-content:center;gap:4px}
.ln.cl{right:auto;left:20px;bottom:76px}
.ln.tab{top:100px;bottom:auto;right:0;width:auto;padding:0 10px 0 8px;border-radius:14px 0 0 14px;box-shadow:0 8px 24px rgba(0,0,0,.22)}
.dot{display:none;position:absolute;top:2px;right:2px;width:14px;height:14px;border-radius:7px;background:#34C759;box-shadow:0 0 0 2.5px #fff}
.tab .dot{top:6px;left:6px;width:10px;height:10px;box-shadow:0 0 0 2px #fff}
.ln[data-on] .dot{display:block}
.gd,.mk{position:fixed;left:0;right:0;pointer-events:none;display:none}
.gd{height:10px;background:rgba(255,214,10,.55);box-shadow:0 0 0 1px rgba(0,0,0,.15)}
.mk{background:rgba(0,0,0,.55)}.mk.t{top:0}.mk.b{bottom:0}`;

let state: A11yState;
let cfg: A11yConfig = {};
let t: A11yText = A11Y_TEXT;
let launcher: HTMLButtonElement | undefined;
let overlay: HTMLElement[] = [];
let y = 0;
let frame = 0;

export const getState = () => state;
export const config = () => cfg;
export const text = () => t;

export function initA11y(config: A11yConfig = {}) {
  cfg = config;
  t = { ...A11Y_TEXT, ...config.text };
  pageStyle();
  const root = shadow(config);
  css("a11y", CSS);
  document.documentElement.style.setProperty("--a11y-accent", config.accent || "#0071E3");

  // Overlays go first so the panel stacks above the reading mask.
  overlay = [el('<div class="gd" aria-hidden="true"></div>'), el('<div class="mk t" aria-hidden="true"></div>'), el('<div class="mk b" aria-hidden="true"></div>')];
  root.append(...overlay);

  const kind = config.launcher || "circle-right";
  const cls = kind === "side-tab" ? "tab" : kind === "circle-left" ? "cl" : "";
  launcher = el<HTMLButtonElement>(`<button class="ln ${cls}" aria-label="${esc(t.open)}" aria-expanded="false">${
    kind === "side-tab" ? icon('<path d="m15 6-6 6 6 6"/>', 16, 2.4) + PERSON(24) : PERSON(28)
  }<span class="dot"></span></button>`);
  launcher.onclick = openA11y;
  root.appendChild(launcher);

  y = innerHeight / 2;
  addEventListener("pointermove", onMove, { passive: true });
  setA11y(load());
}

/** Open the panel (loads its code on first use). */
export async function openA11y() {
  (await import("./panel")).openPanel(launcher!);
}

/** Change settings from code or the panel. Applies, saves and updates the launcher dot. */
export function setA11y(next: A11yState) {
  state = next;
  apply(state, cfg.fontUrl === undefined ? FONT : cfg.fontUrl);
  save(state);
  launcher?.toggleAttribute("data-on", isActive(state));
  drawOverlay();
}

/** Re-apply after a framework replaced <html> attributes or the page content. */
export function refreshA11y() {
  if (state) setA11y(state);
}

function onMove(e: PointerEvent) {
  y = e.clientY;
  if ((state?.guide || state?.mask) && !frame) frame = requestAnimationFrame(drawOverlay);
}

function drawOverlay() {
  frame = 0;
  const [g, top, bottom] = overlay;
  if (!g) return;
  g.style.display = state.guide ? "block" : "none";
  g.style.top = y - 5 + "px";
  top.style.display = bottom.style.display = state.mask ? "block" : "none";
  top.style.height = Math.max(0, y - 60) + "px";
  bottom.style.top = y + 60 + "px";
}

export function destroyA11y() {
  removeEventListener("pointermove", onMove);
  launcher?.remove();
  overlay.forEach((o) => o.remove());
  launcher = undefined;
  overlay = [];
}
