import type { BaseConfig } from "./types";

// One host element holds both widgets. Shadow DOM keeps site CSS out and keeps
// the accessibility filters (applied to `body > :not(#sw-root)`) off the widgets.
export const HOST_ID = "sw-root";

const BASE_CSS = `:host{all:initial;position:relative;z-index:2147483000;font:400 15px/1.4 -apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;color:var(--tx);--tx:#1D1D1F;--tx2:#6E6E73;--bg:#F2F2F7;--cell:#fff;--sep:rgba(60,60,67,.18);--fill:rgba(120,120,128,.12);--glass:rgba(255,255,255,.78);--hair:rgba(0,0,0,.08);--sh:.14;--scrim:rgba(0,0,0,.32);--off:rgba(120,120,128,.16);--grab:rgba(60,60,67,.3);--atx:var(--atx-l);--tint:var(--tint-l)}
:host([data-dark]){--tx:#F5F5F7;--tx2:rgba(235,235,245,.62);--bg:#1C1C1E;--cell:#2C2C2E;--sep:rgba(84,84,88,.6);--fill:rgba(118,118,128,.28);--glass:rgba(30,30,32,.74);--hair:rgba(255,255,255,.12);--sh:.5;--scrim:rgba(0,0,0,.55);--off:rgba(120,120,128,.36);--grab:rgba(235,235,245,.3);--atx:var(--atx-d);--tint:var(--tint-d)}
*{box-sizing:border-box}[hidden]{display:none!important}
button{font:inherit;color:inherit;border:0;margin:0;cursor:pointer;background:none}
a{color:var(--atx);text-decoration:none;font-weight:500}
h2{margin:0;font-size:22px;font-weight:700;letter-spacing:-.02em}
:focus-visible{outline:3px solid var(--a);outline-offset:2px}
.glass{background:var(--glass);-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);box-shadow:0 0 0 .5px var(--hair),0 20px 50px rgba(0,0,0,var(--sh))}
.cap{height:44px;padding:0 20px;border-radius:22px;font-size:15px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;transition:transform .12s,filter .12s}
.cap:active{transform:scale(.97)}.cap:hover{filter:brightness(.96)}
.gray{background:var(--fill);color:var(--tx)}.pri{background:var(--a);color:var(--on)}.tnt{background:var(--tint);color:var(--atx)}.txt{color:var(--atx);padding:0 12px}
.sw{width:51px;height:31px;border-radius:16px;position:relative;flex:none;background:var(--off);transition:background .2s}
.sw:after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 3px 8px rgba(0,0,0,.15),0 1px 1px rgba(0,0,0,.16);transition:left .2s}
.sw[aria-checked=true]{background:#34C759}.sw[aria-checked=true]:after{left:22px}
.x{width:30px;height:30px;border-radius:15px;background:var(--fill);color:var(--tx2);display:inline-flex;align-items:center;justify-content:center;flex:none}
.grab{display:none;width:36px;height:5px;border-radius:3px;background:var(--grab);margin:8px auto 0}
.grp{border-radius:12px;background:var(--cell);overflow:hidden}
.row{display:flex;align-items:center;gap:12px;padding:0 14px 0 16px;min-height:52px}
.row+.row{box-shadow:inset 0 .5px 0 var(--sep)}
.col{flex:1;display:flex;flex-direction:column;gap:2px;min-width:0;padding:8px 0}
.sub{font-size:13px;line-height:1.4;color:var(--tx2)}
.ico{display:inline-flex;align-items:center;justify-content:center;flex:none}
.scroll{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--grab) transparent}
.scroll::-webkit-scrollbar{width:12px}.scroll::-webkit-scrollbar-track{background:transparent}
.scroll::-webkit-scrollbar-thumb{background:var(--grab);border-radius:12px;border:4px solid transparent;background-clip:padding-box}
.scroll::-webkit-scrollbar-thumb:hover{background-color:var(--tx2)}
@media (max-width:600px){.grab{display:block}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;

let host: HTMLElement | undefined;
let root: ShadowRoot | undefined;
let mq: MediaQueryList | undefined;

/** Shadow root shared by both widgets; created on first call. */
export function shadow(cfg: BaseConfig = {}): ShadowRoot {
  if (!root) {
    host = document.createElement("div");
    host.id = HOST_ID;
    root = host.attachShadow({ mode: "open" });
    css("base", BASE_CSS);
    theme(cfg);
  }
  remount();
  return root;
}

/** Put the host back after a framework swapped `<body>` (Astro ClientRouter). */
export function remount() {
  if (host && !host.isConnected) document.body.appendChild(host);
}

/** Add a stylesheet to the shadow root once per id. */
export function css(id: string, text: string) {
  if (root!.getElementById("sw-css-" + id)) return;
  const s = document.createElement("style");
  s.id = "sw-css-" + id;
  s.textContent = text;
  root!.appendChild(s);
}

export function theme({ accent = "#0071E3", theme = "auto" }: BaseConfig) {
  const h = host!;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16) / 255);
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const rgb = (f: (v: number) => number, a = 1) => `rgba(${[r, g, b].map((v) => Math.round(f(v) * 255))},${a})`;
  const same = (v: number) => v;
  const vars: Record<string, string> = {
    a: accent,
    // White text on the accent when contrast >= 3:1, else ink.
    on: 1.05 / (L + 0.05) >= 3 ? "#fff" : "#1D1D1F",
    "atx-l": L > 0.35 ? "#1D1D1F" : accent,
    // Accent as text in dark mode: mixed 35% toward white.
    "atx-d": rgb((v) => v + (1 - v) * 0.35),
    "tint-l": rgb(same, 0.1),
    "tint-d": rgb(same, 0.22),
  };
  for (const k in vars) h.style.setProperty("--" + k, vars[k]);
  const dark = (on: boolean) => h.toggleAttribute("data-dark", on);
  if (theme === "auto") {
    mq ??= matchMedia("(prefers-color-scheme: dark)");
    dark(mq.matches);
    mq.onchange = (e) => dark(e.matches);
  } else dark(theme === "dark");
}

export function destroyHost() {
  host?.remove();
  if (mq) mq.onchange = null;
  host = root = mq = undefined;
}
