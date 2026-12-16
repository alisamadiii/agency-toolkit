// Server-safe: SiteWidgetsHead renders in the root layout <head>.
import { headScript } from "site-widgets/head";
import type { Config } from "site-widgets";

export { SiteWidgets, ConsentGate, useConsent, openPreferences, openA11y, acceptAll, rejectAll, hasConsent } from "site-widgets/react";
export type { Config };

/** Put inside <head> in app/layout.tsx, before any Google tag. Pass the same config as <SiteWidgets>. */
export function SiteWidgetsHead(props: Config) {
  return <script id="site-widgets-head" dangerouslySetInnerHTML={{ __html: headScript(props) }} />;
}
