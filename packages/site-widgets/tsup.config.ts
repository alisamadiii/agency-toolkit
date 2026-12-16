import { defineConfig } from "tsup";

const shared = { format: ["esm" as const], dts: true, minify: true, target: "es2020", treeshake: true };

export default defineConfig([
  {
    ...shared,
    entry: {
      index: "src/index.ts",
      "consent/index": "src/consent/index.ts",
      "a11y/index": "src/a11y/index.ts",
      head: "src/head.ts",
      "astro/index": "src/astro/index.ts",
    },
    splitting: true,
    external: ["astro"],
  },
  {
    ...shared,
    entry: { "react/index": "src/react/index.tsx" },
    external: ["react", "site-widgets"],
    // Imports core through the package name so the app keeps one copy of the widget state.
    banner: { js: '"use client";' },
    treeshake: false, // rollup treeshake strips the directive
  },
  {
    ...shared,
    entry: { "next/index": "src/next/index.tsx" },
    external: ["react", /^site-widgets/],
  },
  {
    entry: { "site-widgets": "src/iife.ts" },
    format: ["iife"],
    globalName: "SiteWidgets",
    minify: true,
    target: "es2020",
    outExtension: () => ({ js: ".iife.js" }),
  },
]);
