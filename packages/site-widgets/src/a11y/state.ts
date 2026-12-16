import { PAGE_CSS } from "./page-css";

export type ColorMode = "default" | "dark" | "high" | "mono";

export interface A11yState {
  /** Index into SIZES. */
  size: number;
  read: boolean;
  space: boolean;
  color: ColorMode;
  noimg: boolean;
  text: boolean;
  still: boolean;
  links: boolean;
  heads: boolean;
  guide: boolean;
  mask: boolean;
  profile: ProfileId | null;
}

export type ProfileId = "low" | "dys" | "focus" | "motion";
export type Flag = "read" | "space" | "noimg" | "text" | "still" | "links" | "heads" | "guide" | "mask";

export const SIZES = [1, 1.15, 1.3, 1.5, 1.75];
export const KEY = "a11y";

export const DEFAULTS: A11yState = {
  size: 0, read: false, space: false, color: "default", noimg: false, text: false,
  still: false, links: false, heads: false, guide: false, mask: false, profile: null,
};

export const PROFILES: Record<ProfileId, Partial<A11yState>> = {
  low: { size: 2, color: "high", links: true },
  dys: { read: true, space: true },
  focus: { mask: true, still: true },
  motion: { still: true },
};

const CLASS_FLAGS: Flag[] = ["read", "space", "noimg", "text", "still", "links", "heads"];

export function load(): A11yState {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {}
  const s = { ...DEFAULTS, ...JSON.parse(saved || "{}") };
  // Respect the OS setting on first visit.
  if (!saved && matchMedia("(prefers-reduced-motion: reduce)").matches) s.still = true;
  return s;
}

export function save(s: A11yState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export const isActive = (s: A11yState) =>
  s.size > 0 || s.color !== "default" || CLASS_FLAGS.some((k) => s[k]) || s.guide || s.mask;

/** Picking the selected profile again clears it. */
export const pickProfile = (s: A11yState, id: ProfileId): A11yState =>
  s.profile === id ? { ...DEFAULTS } : { ...DEFAULTS, ...PROFILES[id], profile: id };

/** Make sure the page stylesheet exists (the head script may have added it already). */
export function pageStyle() {
  if (document.getElementById("sw-a11y")) return;
  const st = document.createElement("style");
  st.id = "sw-a11y";
  st.textContent = PAGE_CSS;
  document.head.appendChild(st);
}

/** Classes + side effects on the page. */
export function apply(s: A11yState, fontUrl: string | false) {
  const h = document.documentElement;
  if (s.noimg) altBoxes(); // measure images before they are hidden
  h.style.setProperty("--a11y-scale", String(SIZES[s.size] || 1));
  h.classList.toggle("a11y-size", s.size > 0);
  for (const k of CLASS_FLAGS) h.classList.toggle("a11y-" + k, s[k]);
  for (const m of ["dark", "high", "mono"]) h.classList.toggle("a11y-" + m, s.color === m);
  if (s.still) document.querySelectorAll("video").forEach((v) => v.pause());
  if (s.read && fontUrl && !document.getElementById("sw-font")) {
    const l = document.createElement("link");
    l.id = "sw-font";
    l.rel = "stylesheet";
    l.href = fontUrl;
    document.head.appendChild(l);
  }
}

/** "Image: {alt}" box after each image with alt text; decorative images get nothing. */
function altBoxes() {
  document.querySelectorAll<HTMLImageElement>("img:not([data-a11y])").forEach((img) => {
    img.dataset.a11y = "1";
    const alt = img.alt.trim();
    if (!alt) return;
    const box = document.createElement("div");
    box.className = "a11y-alt";
    // Hidden already when the head script applied settings: fall back to the width/height attributes.
    const w = img.offsetWidth || +img.getAttribute("width")!, ht = img.offsetHeight || +img.getAttribute("height")!;
    box.style.cssText = `width:${w ? w + "px" : "100%"};min-height:${ht ? ht + "px" : "auto"}`;
    box.textContent = "Image: " + alt;
    img.after(box);
  });
}
