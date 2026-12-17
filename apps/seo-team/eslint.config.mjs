import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Reference components from the handoff are used exactly as given: the chart keeps its spring state in a ref on purpose.
  {
    files: ["src/components/LineChart.tsx", "src/components/RankGrid.tsx", "src/components/controls.tsx"],
    rules: { "react-hooks/refs": "off", "react-hooks/set-state-in-effect": "off", "@next/next/no-img-element": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "handoff/**",
  ]),
]);

export default eslintConfig;
