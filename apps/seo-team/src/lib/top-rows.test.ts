import { describe, expect, it } from "vitest";
import { keepTop } from "./top-rows";

describe("keeping Search Console's top rows", () => {
  it("keeps a search with no clicks but many views", () => {
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => ({ key: `clicked ${i}`, clicks: 10 - i, impressions: 20 })),
      { key: "donut menu", clicks: 0, impressions: 1012 },
      { key: "rare", clicks: 0, impressions: 1 },
    ];
    const kept = keepTop(rows, 3).map((r) => r.key);
    expect(kept).toContain("donut menu");
    expect(kept).not.toContain("rare");
    expect(kept.slice(0, 3)).toEqual(["clicked 0", "clicked 1", "clicked 2"]);
  });
  it("keeps everything when there are fewer rows than the limit", () => {
    expect(keepTop([{ clicks: 0, impressions: 1 }], 10)).toHaveLength(1);
  });
});
