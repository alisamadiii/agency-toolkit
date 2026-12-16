/** Escape text for innerHTML. */
export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

/** First element of an HTML string. */
export function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild as T;
}

/** 24×24 stroke icon. */
export const icon = (d: string, size = 20, stroke = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const CLOSE = icon('<path d="M18 6 6 18M6 6l12 12"/>', 14, 2.4);

const FOCUSABLE = 'button,a[href],input,[tabindex]:not([tabindex="-1"])';

/**
 * Dialog behaviour: focus first control, trap Tab inside, Esc closes.
 * Returns a release function; pass the opener to return focus to it.
 */
export function trap(dialog: HTMLElement, close: () => void) {
  const root = dialog.getRootNode() as ShadowRoot;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") return e.preventDefault(), close();
    if (e.key !== "Tab") return;
    const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
    const first = items[0], last = items[items.length - 1];
    const cur = root.activeElement;
    if (e.shiftKey && cur === first) e.preventDefault(), last.focus();
    else if (!e.shiftKey && cur === last) e.preventDefault(), first.focus();
  };
  dialog.addEventListener("keydown", onKey);
  dialog.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  return (opener?: HTMLElement | null) => {
    dialog.removeEventListener("keydown", onKey);
    opener?.focus();
  };
}
