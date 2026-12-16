import { initConsent, destroyConsent, config as consentConfig, type ConsentConfig } from "./consent/index";
import { initA11y, destroyA11y, refreshA11y, type A11yConfig } from "./a11y/index";
import { readConsent, unblock } from "./consent/store";
import { destroyHost, remount as remountHost } from "./shared/host";
import type { BaseConfig } from "./shared/types";

export { initConsent, openPreferences, acceptAll, rejectAll, choose } from "./consent/index";
export { readConsent, saveConsent, hasConsent, onConsentChange, type Consent, type Category } from "./consent/store";
export { initA11y, openA11y, setA11y, getState as getA11y } from "./a11y/index";
export { headScript, runHead } from "./head";
export type { ConsentConfig, A11yConfig, BaseConfig };

export interface Config extends BaseConfig {
  consent?: Omit<ConsentConfig, keyof BaseConfig> | false;
  a11y?: Omit<A11yConfig, keyof BaseConfig> | false;
}

/** Start both widgets (either can be turned off with `false`). */
export function init(cfg: Config = {}) {
  const base = { accent: cfg.accent, theme: cfg.theme };
  if (cfg.consent !== false) initConsent({ ...base, ...cfg.consent });
  if (cfg.a11y !== false) initA11y({ ...base, ...cfg.a11y });
  return { destroy, remount };
}

/** After client-side navigation replaced <body>/<html> attributes (Astro ClientRouter). */
export function remount() {
  remountHost();
  refreshA11y();
  const c = readConsent(consentConfig());
  if (c) unblock(c);
}

export function destroy() {
  destroyConsent();
  destroyA11y();
  destroyHost();
}
