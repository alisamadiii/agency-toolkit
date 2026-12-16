import { defineConfig } from "astro/config";
import siteWidgets from "site-widgets/astro";

export default defineConfig({
  prefetch: { prefetchAll: true },
  integrations: [
    siteWidgets({
      accent: "#0071E3",
      consent: { privacyUrl: "/privacy", cookiePolicyUrl: "/cookies", categories: ["analytics", "marketing"] },
      a11y: { launcher: "circle-right", statementUrl: "/accessibility" },
    }),
  ],
});
