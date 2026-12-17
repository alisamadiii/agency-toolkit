import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every prompt Claude gets says the Business Profile is read only. The test call has nothing to say about it. */
describe("prompts", () => {
  const dirs = ["prompts", "handoff/build/prompts"];
  const files = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".md") && f !== "check.md").map((f) => join(d, f)));
  it.each(files)("%s forbids writing to the Google Business Profile", (file) => {
    expect(readFileSync(file, "utf8")).toContain("Google Business Profile is read only. Never write");
  });
  it("found the prompts", () => expect(files.length).toBeGreaterThanOrEqual(4));
});
