// Prints gzip sizes: what a page loads up front vs. on first open.
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";

const gz = (f) => gzipSync(readFileSync(f), { level: 9 }).length;
const files = readdirSync("dist").filter((f) => f.endsWith(".js"));
const lazy = files.filter((f) => /^(panel|prefs)-/.test(f));
const eager = ["index.js", ...files.filter((f) => f.startsWith("chunk-"))];
const kb = (n) => (n / 1024).toFixed(1) + " KB";
const sum = (list) => list.reduce((n, f) => n + gz("dist/" + f), 0);

console.log("both widgets, loaded up front:", kb(sum(eager)));
for (const f of lazy) console.log(`lazy ${f.split("-")[0]} (on first open):`, kb(gz("dist/" + f)));
console.log("CDN build (everything):", kb(gz("dist/site-widgets.iife.js")));
