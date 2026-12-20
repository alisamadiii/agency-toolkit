import { describe, expect, it } from "vitest";
import { crumbs, openGroup } from "../lib/tabs";
import { cut, isHidden, missingFromSitemap, pageChecks, type PageTags } from "../lib/pages";

const page = (o: Partial<PageTags> = {}): PageTags => ({ path: "/brake-repair", url: "https://riversideauto.example/brake-repair", title: "Brake Repair on the Westside | Riverside Auto",
  description: "Fast brake repair on the Westside with a price before we start.", robots: "index, follow", canonical: "https://riversideauto.example/brake-repair/", ogImage: { width: 1200, height: 630 }, ...o });

describe("tabs", () => {
  it("builds breadcrumbs with the sub-tab only when there is one", () => {
    expect(crumbs("ai")).toEqual(["Visibility", "AI answers"]);
    expect(crumbs("business")).toEqual(["Business"]);
    expect(crumbs("activity")).toEqual(["Activity"]);
  });
  it("remembers the last sub-tab per main tab", () => {
    expect(openGroup("visibility", {})).toBe("google");
    expect(openGroup("visibility", { visibility: "backlinks" })).toBe("backlinks");
    expect(openGroup("website", { website: "ai" })).toBe("pages");
  });
});

describe("pages", () => {
  it("is good when everything is in range", () => {
    const r = pageChecks(page());
    expect(r.state).toBe("good");
    expect(r.checks.map((c) => c.value)).toEqual(["45 of 60 letters", "63 of 155 letters", "Yes", "1200 × 630", "Points to itself"]);
  });
  it("hides on noindex or a canonical to another page", () => {
    expect(isHidden(page({ robots: "noindex, follow" }))).toBe(true);
    expect(isHidden(page({ canonical: "https://riversideauto.example/" }))).toBe(true);
    expect(pageChecks(page({ robots: "noindex" })).short.title).toBe("Hidden");
  });
  it("words short, long and missing tags plainly", () => {
    const r = pageChecks(page({ title: "Contact", description: "", ogImage: null }));
    expect(r.state).toBe("work");
    expect(r.short).toEqual({ title: "Too short", description: "Missing", share: "No image" });
    expect(pageChecks(page({ title: "x".repeat(70) })).short.title).toBe("70 letters");
    expect(pageChecks(page({ ogImage: { width: 600, height: 315 } })).short.share).toBe("Too small");
  });
  it("finds linked pages missing from the sitemap and cuts titles", () => {
    expect(missingFromSitemap(["/", "/old-specials/", "/tires"], ["/", "/tires/"])).toEqual(["/old-specials"]);
    expect(cut("a".repeat(65), 60)).toHaveLength(60);
  });
});
