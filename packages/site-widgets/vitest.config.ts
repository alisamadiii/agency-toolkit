import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "happy-dom" },
  resolve: {
    alias: {
      "site-widgets/react": new URL("./src/react/index.tsx", import.meta.url).pathname,
      "site-widgets/head": new URL("./src/head.ts", import.meta.url).pathname,
      "site-widgets": new URL("./src/index.ts", import.meta.url).pathname,
    },
  },
});
