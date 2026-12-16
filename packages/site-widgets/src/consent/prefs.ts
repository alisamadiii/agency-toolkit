// Preferences sheet. Loaded on demand so first paint only ships the banner.
import { css } from "../shared/host";
import { CLOSE, el, esc, icon, trap } from "../shared/dom";
import { acceptAll, categories, choose, config, rejectAll, text } from "./index";
import { readConsent, type Category } from "./store";

const CSS = `.scr{position:fixed;inset:0;background:var(--scrim)}
.sh{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,calc(100% - 48px));max-height:calc(100% - 64px);display:flex;flex-direction:column;background:var(--bg);border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.35);overflow:hidden;animation:pop .35s cubic-bezier(.2,.8,.2,1) both}
.hd{padding:18px 20px 8px;display:flex;align-items:flex-start;gap:12px}.hd .col{padding:0;gap:4px}.hd .sub{font-size:14px;line-height:1.45}
.bd{padding:8px 20px 4px;display:flex;flex-direction:column;gap:8px}
.sh .row{gap:14px;padding:14px 16px}.sh .col{padding:0}
.ci{width:30px;height:30px;border-radius:7px;color:#fff}
.sh .col b{font-size:16px;font-weight:600;letter-spacing:-.01em}
.on{font-size:15px;color:var(--tx2);flex:none}
.nt{padding:4px 16px 8px;line-height:1.45}
.ft{padding:12px 20px 20px;display:flex;gap:8px;align-items:center;border-top:.5px solid var(--sep)}.ft i{flex:1}
@keyframes pop{from{opacity:0;transform:translate(-50%,-48%) scale(.97)}}
@media (max-width:600px){.sh{left:0;right:0;top:auto;bottom:0;width:auto;transform:none;max-height:92%;border-radius:22px 22px 0 0;animation:none}.ft{flex-direction:column-reverse;align-items:stretch}.ft .cap{width:100%;height:50px;border-radius:25px;font-size:17px}.ft i{display:none}}`;

const ICONS: Record<Category | "necessary", [string, string]> = {
  necessary: ["#8E8E93", '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'],
  functional: ["#0A84FF", '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'],
  analytics: ["#FF9F0A", '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>'],
  marketing: ["#FF375F", '<path d="M3 11l18-7v16L3 13z"/><path d="M7 12v6a2 2 0 0 0 2 2h1"/>'],
};

export function openSheet() {
  const t = text(), cfg = config();
  const root = (document.getElementById("sw-root") as HTMLElement).shadowRoot!;
  if (root.querySelector(".sh")) return;
  css("prefs", CSS);
  const prev = root.activeElement as HTMLElement | null;
  const stored = readConsent(cfg);

  const row = (k: Category | "necessary") => {
    const [bg, d] = ICONS[k];
    const [title, desc] = t[k];
    const ctl =
      k === "necessary"
        ? `<span class="on">${esc(t.alwaysOn)}</span>`
        : `<button class="sw" role="switch" data-k="${k}" aria-checked="${!!stored?.[k]}" aria-label="${esc(title)}"></button>`;
    return `<div class="row"><span class="ci ico" style="background:${bg}">${icon(d, 16)}</span><span class="col"><b>${esc(title)}</b><span class="sub">${esc(desc)}</span></span>${ctl}</div>`;
  };

  const wrap = el(`<div><div class="scr"></div><section class="sh" role="dialog" aria-modal="true" aria-labelledby="sw-ck-t"><span class="grab"></span>
<div class="hd"><span class="col"><h2 id="sw-ck-t">${esc(t.prefsTitle)}</h2><span class="sub">${esc(t.prefsBody)}</span></span><button class="x" data-a="x" aria-label="${esc(t.close)}">${CLOSE}</button></div>
<div class="bd scroll"><div class="grp">${row("necessary")}${categories().map(row).join("")}</div><span class="sub nt">${esc(t.note)}${
    cfg.cookiePolicyUrl ? ` <a href="${esc(cfg.cookiePolicyUrl)}">${esc(t.cookiePolicy)}</a>` : ""
  }</span></div>
<div class="ft"><button class="cap gray" data-a="r">${esc(t.reject)}</button><i></i><button class="cap tnt" data-a="a">${esc(t.accept)}</button><button class="cap pri" data-a="s">${esc(t.save)}</button></div>
</section></div>`);
  const sheet = wrap.querySelector<HTMLElement>(".sh")!;

  const bn = root.querySelector<HTMLElement>(".bn");
  if (bn) bn.hidden = true;
  const close = () => {
    wrap.remove();
    if (bn) bn.hidden = false;
    // The banner button that opened us may be gone after a choice; fall back to the cookie button.
    release(prev?.isConnected ? prev : root.querySelector<HTMLElement>(".ck"));
  };
  wrap.onclick = (e) => {
    const target = e.target as HTMLElement;
    if (target.classList.contains("scr")) return close();
    const b = target.closest("button");
    if (!b) return;
    if (b.dataset.k) return b.setAttribute("aria-checked", String(b.getAttribute("aria-checked") !== "true"));
    const a = b.dataset.a;
    if (a === "x") return close();
    if (a === "a") acceptAll();
    else if (a === "r") rejectAll();
    else if (a === "s") {
      const choice: Record<string, boolean> = {};
      sheet.querySelectorAll<HTMLElement>("[data-k]").forEach((s) => (choice[s.dataset.k!] = s.getAttribute("aria-checked") === "true"));
      choose(choice);
    }
    close();
  };
  root.appendChild(wrap);
  const release = trap(sheet, close);
}
