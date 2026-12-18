import { describe, expect, it } from "vitest";
import { firstDir, sortRows } from "./sort-rows";

const rows = [
  { name: "bunny donuts", clicks: 11, seen: 81, position: 2 },
  { name: "donuts near me", clicks: 5, seen: 384, position: 4.4 },
  { name: "Bunny's donut shop", clicks: 4, seen: 18, position: 1.6 },
  { name: "never shown", clicks: 0, seen: 0, position: 0 },
];
const names = (r: typeof rows) => r.map((x) => x.name);

describe("sorting Scout's tables", () => {
  it("sorts counts biggest first, then flips", () => {
    expect(names(sortRows(rows, { key: "seen", dir: firstDir("seen") }))).toEqual(["donuts near me", "bunny donuts", "Bunny's donut shop", "never shown"]);
    expect(names(sortRows(rows, { key: "clicks", dir: "asc" }))[0]).toBe("never shown");
  });
  it("puts the best spot first, and rows Google never showed last both ways", () => {
    expect(names(sortRows(rows, { key: "spot", dir: firstDir("spot") }))).toEqual(["Bunny's donut shop", "bunny donuts", "donuts near me", "never shown"]);
    expect(names(sortRows(rows, { key: "ctr", dir: "asc" })).at(-1)).toBe("never shown");
    expect(names(sortRows(rows, { key: "ctr", dir: "desc" }))[0]).toBe("Bunny's donut shop");
  });
  it("sorts names A to Z without caring about case", () => {
    expect(names(sortRows(rows, { key: "name", dir: "asc" }))).toEqual(["bunny donuts", "Bunny's donut shop", "donuts near me", "never shown"]);
  });
});
