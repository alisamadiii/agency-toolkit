// Consent state, Google Consent Mode v2 and script unblocking. No UI.

export type Category = "functional" | "analytics" | "marketing";
export const CATEGORIES: Category[] = ["functional", "analytics", "marketing"];

export interface Consent {
  v: number;
  necessary: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
  /** ISO date of the choice. */
  at: string;
}

export interface StoreOptions {
  /** Bump to ask everyone again (e.g. after a cookie policy change). */
  version?: number;
  /** localStorage key. */
  storageKey?: string;
  /** Ask again after this many days. */
  maxAgeDays?: number;
}

export type Choice = Partial<Record<Category, boolean>>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const EVENT = "consent:change";

const key = (o: StoreOptions) => o.storageKey || "consent";

export function readConsent(o: StoreOptions = {}): Consent | null {
  try {
    const c = JSON.parse(localStorage.getItem(key(o)) || "null") as Consent | null;
    if (!c || c.v !== (o.version ?? 1)) return null;
    if (Date.now() - Date.parse(c.at) > (o.maxAgeDays ?? 365) * 864e5) return null;
    return c;
  } catch {
    return null;
  }
}

export function saveConsent(choice: Choice, o: StoreOptions = {}): Consent {
  const c: Consent = {
    v: o.version ?? 1,
    necessary: true,
    functional: !!choice.functional,
    analytics: !!choice.analytics,
    marketing: !!choice.marketing,
    at: new Date().toISOString(),
  };
  try {
    localStorage.setItem(key(o), JSON.stringify(c));
  } catch {}
  applyConsent(c);
  dispatchEvent(new CustomEvent(EVENT, { detail: c }));
  return c;
}

/** Push Consent Mode update and run the scripts/iframes this choice allows. */
export function applyConsent(c: Consent) {
  const g = (on: boolean) => (on ? "granted" : "denied");
  window.gtag?.("consent", "update", {
    analytics_storage: g(c.analytics),
    ad_storage: g(c.marketing),
    ad_user_data: g(c.marketing),
    ad_personalization: g(c.marketing),
    functionality_storage: g(c.functional),
    personalization_storage: g(c.functional),
  });
  unblock(c);
}

/**
 * `<script type="text/plain" data-consent="analytics" src="…">` → real script.
 * `<iframe data-consent="marketing" data-src="…">` → src set.
 */
export function unblock(c: Pick<Consent, Category>) {
  document.querySelectorAll<HTMLElement>("[data-consent]").forEach((old) => {
    const cat = old.dataset.consent as Category;
    if (!c[cat]) return;
    if (old instanceof HTMLScriptElement) {
      if (old.type !== "text/plain") return;
      const s = document.createElement("script");
      for (const a of old.attributes) if (a.name !== "type" && a.name !== "data-consent") s.setAttribute(a.name, a.value);
      if (old.src) s.async = old.async; // keep source order unless the original asked for async
      s.text = old.text;
      old.replaceWith(s);
    } else if (old.dataset.src && !old.getAttribute("src")) {
      old.setAttribute("src", old.dataset.src);
    }
  });
}

export function hasConsent(cat: Category | "necessary", o?: StoreOptions) {
  return cat === "necessary" || !!readConsent(o)?.[cat];
}

/** Listen for choices. Returns an unsubscribe function. */
export function onConsentChange(cb: (c: Consent) => void) {
  const h = (e: Event) => cb((e as CustomEvent<Consent>).detail);
  addEventListener(EVENT, h);
  return () => removeEventListener(EVENT, h);
}
