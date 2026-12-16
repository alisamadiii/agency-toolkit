// Settings panel. Loaded on demand: pages only ship the launcher until someone opens it.
import { css } from "../shared/host";
import { CLOSE, el, esc, icon, trap } from "../shared/dom";
import { PERSON, config, getState, setA11y, text } from "./index";
import { DEFAULTS, SIZES, pickProfile, type ColorMode, type Flag, type ProfileId } from "./state";

const CSS = `.pn{position:fixed;right:16px;top:16px;bottom:16px;width:380px;display:flex;flex-direction:column;background:var(--bg);color:var(--tx);border-radius:22px;box-shadow:0 0 0 .5px var(--hair),0 30px 80px rgba(0,0,0,.28);overflow:hidden;animation:sl .35s cubic-bezier(.2,.8,.2,1) both}
.ph{padding:16px 16px 10px 20px;display:flex;align-items:center;gap:12px}.ph h2{flex:1}
.pt{width:34px;height:34px;border-radius:9px;background:var(--a);color:var(--on)}
.pb{flex:1;padding:4px 16px 16px;display:flex;flex-direction:column;gap:20px}
.sc{display:flex;flex-direction:column;gap:6px}
.lb{font-size:13px;color:var(--tx2);padding:0 16px;text-transform:uppercase;letter-spacing:.02em}
.tl{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tile{border-radius:14px;padding:12px;display:flex;flex-direction:column;align-items:flex-start;gap:8px;min-height:84px;text-align:left;background:var(--cell)}
.tile b{font-size:15px;font-weight:600}.tile small{font-size:12px;opacity:.75;display:block;margin-top:1px}
.ti{width:30px;height:30px;border-radius:8px;background:var(--fill)}
.tile[aria-pressed=true]{background:var(--a);color:var(--on)}.tile[aria-pressed=true] .ti{background:rgba(255,255,255,.22)}
.pn .row>.col>span:first-child{font-size:16px}.pn .row .sub{font-size:12px}
.pn .row.z{padding-right:12px;min-height:56px}
.stp{display:inline-flex;align-items:center;border-radius:10px;background:var(--fill);padding:3px}
.stp button{width:40px;height:34px;border-radius:8px;font-size:14px;font-weight:600}
.stp button:last-child{background:var(--cell);box-shadow:0 1px 2px rgba(0,0,0,.12);font-size:18px}
.stp span{min-width:52px;text-align:center;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.seg{display:flex;gap:2px;padding:2px;border-radius:10px;background:var(--fill)}
.seg button{flex:1;height:32px;border-radius:8px;font-size:13px}
.seg [aria-checked=true]{background:var(--cell);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.pf{display:flex;flex-direction:column;gap:10px;align-items:center;padding-top:4px}.pf a{font-size:13px;font-weight:400}
.rs{width:100%;height:44px;border-radius:12px;background:var(--cell);font-size:16px;font-weight:500;color:#FF3B30}
@keyframes sl{from{opacity:0;transform:translateX(24px)}}
@media (max-width:600px){.pn{left:0;right:0;top:auto;bottom:0;width:auto;max-height:88%;border-radius:22px 22px 0 0;animation:none}}`;

const PROFILE_ICONS: Record<ProfileId, string> = {
  low: icon('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', 17),
  dys: icon('<path d="M4 19 9 5l5 14M6 14h6M16 9v10M16 9a3 3 0 0 1 4 2.8V19"/>', 17),
  focus: icon('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', 17),
  motion: icon('<path d="M10 4v16M14 4v16"/>', 17, 2.4),
};
const MODES: ColorMode[] = ["default", "dark", "high", "mono"];

let panel: HTMLElement | undefined;
let release: ((to?: HTMLElement | null) => void) | undefined;

export function openPanel(launcher: HTMLButtonElement) {
  if (panel?.isConnected) return closePanel(launcher);
  css("panel", CSS);
  const t = text(), cfg = config();
  const sw = (k: Flag) => {
    const [label, sub] = t[k];
    return `<div class="row"><span class="col"><span>${esc(label)}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ""}</span><button class="sw" role="switch" data-k="${k}" aria-label="${esc(label)}"></button></div>`;
  };
  const section = (label: string, body: string) => `<div class="sc"><span class="lb">${esc(label)}</span>${body}</div>`;
  const profiles = (Object.keys(PROFILE_ICONS) as ProfileId[])
    .map((p) => `<button class="tile" data-p="${p}"><span class="ti ico">${PROFILE_ICONS[p]}</span><span><b>${esc(t[p][0])}</b><small>${esc(t[p][1])}</small></span></button>`)
    .join("");

  panel = el(`<section class="pn" role="dialog" aria-modal="true" aria-labelledby="sw-ax-t"><span class="grab"></span>
<div class="ph"><span class="pt ico">${PERSON(20)}</span><h2 id="sw-ax-t">${esc(t.title)}</h2><button class="x" data-a="x" aria-label="${esc(t.close)}">${CLOSE}</button></div>
<div class="pb scroll">
${section(t.profiles, `<div class="tl">${profiles}</div>`)}
${section(t.textSection, `<div class="grp"><div class="row z"><span class="col"><span>${esc(t.size)}</span></span><span class="stp"><button data-z="-1" aria-label="${esc(t.smaller)}">A−</button><span aria-live="polite"></span><button data-z="1" aria-label="${esc(t.bigger)}">A+</button></span></div>${sw("read")}${sw("space")}</div>`)}
${section(t.colour, `<div class="seg" role="radiogroup" aria-label="${esc(t.colourMode)}">${MODES.map((m, i) => `<button role="radio" data-m="${m}">${esc(t.modes[i])}</button>`).join("")}</div>`)}
${section(t.content, `<div class="grp">${sw("noimg")}${sw("text")}${sw("still")}</div>`)}
${section(t.reading, `<div class="grp">${sw("links")}${sw("heads")}${sw("guide")}${sw("mask")}</div>`)}
<div class="pf"><button class="rs" data-a="r">${esc(t.reset)}</button>${cfg.statementUrl ? `<a href="${esc(cfg.statementUrl)}">${esc(t.statement)}</a>` : ""}</div>
</div></section>`);

  panel.onclick = (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (!b) return;
    const s = getState(), d = b.dataset;
    if (d.a === "x") return closePanel(launcher);
    if (d.a === "r") setA11y({ ...DEFAULTS });
    // Any single change deselects the active profile.
    else if (d.p) setA11y(pickProfile(s, d.p as ProfileId));
    else if (d.k) setA11y({ ...s, [d.k]: !s[d.k as Flag], profile: null });
    else if (d.m) setA11y({ ...s, color: d.m as ColorMode, profile: null });
    else if (d.z) setA11y({ ...s, size: Math.min(SIZES.length - 1, Math.max(0, s.size + +d.z)), profile: null });
    sync();
  };
  launcher.getRootNode().appendChild(panel);
  launcher.setAttribute("aria-expanded", "true");
  sync();
  release = trap(panel, () => closePanel(launcher));
}

function closePanel(launcher: HTMLButtonElement) {
  panel?.remove();
  panel = undefined;
  launcher.setAttribute("aria-expanded", "false");
  release?.(launcher);
}

/** Reflect state in the controls. */
function sync() {
  const s = getState();
  panel!.querySelectorAll<HTMLElement>("[data-k]").forEach((b) => b.setAttribute("aria-checked", String(!!s[b.dataset.k as Flag])));
  panel!.querySelectorAll<HTMLElement>("[data-p]").forEach((b) => b.setAttribute("aria-pressed", String(s.profile === b.dataset.p)));
  panel!.querySelectorAll<HTMLElement>("[data-m]").forEach((b) => b.setAttribute("aria-checked", String(s.color === b.dataset.m)));
  panel!.querySelector(".stp span")!.textContent = Math.round(SIZES[s.size] * 100) + "%";
}
