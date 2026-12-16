import type { AstroIntegration } from "astro";
import { headScript } from "../head";
import type { Config } from "../index";

/**
 * astro.config.mjs: `integrations: [siteWidgets({ accent: "#0071E3", consent: { privacyUrl: "/privacy" } })]`
 * Works with ClientRouter: re-attaches after each page swap.
 */
export default function siteWidgets(config: Config = {}): AstroIntegration {
  return {
    name: "site-widgets",
    hooks: {
      "astro:config:setup": ({ injectScript }) => {
        injectScript("head-inline", headScript(config));
        injectScript(
          "page",
          // Astro concatenates all injected page scripts into one module (prefetch also imports `init`): use unique names.
          `import { init as __swInit, remount as __swRemount } from "site-widgets"; __swInit(${JSON.stringify(config)}); document.addEventListener("astro:after-swap", __swRemount);`,
        );
      },
    },
  };
}
