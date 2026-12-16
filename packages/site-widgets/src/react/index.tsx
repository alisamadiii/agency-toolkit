import { useEffect, useState, type ReactNode } from "react";
import { init, readConsent, onConsentChange, type Category, type Config, type Consent } from "site-widgets";

export { openPreferences, openA11y, acceptAll, rejectAll, hasConsent } from "site-widgets";
export type { Config, Consent, Category };

/** Mount once near the root. Config is read on mount only. */
export function SiteWidgets(props: Config) {
  useEffect(() => init(props).destroy, []);
  return null;
}

/** Current consent (null until the visitor chooses), updated live. */
export function useConsent(): Consent | null {
  const [c, set] = useState<Consent | null>(null);
  useEffect(() => {
    set(readConsent());
    return onConsentChange(set);
  }, []);
  return c;
}

/** Render children only after the visitor allowed this category (e.g. a YouTube embed). */
export function ConsentGate({ category, children, fallback = null }: { category: Category; children: ReactNode; fallback?: ReactNode }) {
  return <>{useConsent()?.[category] ? children : fallback}</>;
}
