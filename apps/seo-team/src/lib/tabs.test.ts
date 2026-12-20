import { describe, expect, it } from "vitest";
import { crumbs, GROUPS, openGroup, tabFromPath } from "./tabs";

describe("client tabs", () => {
  it("has five main tabs in the design's order", () => {
    expect(GROUPS.map((g) => g.label)).toEqual(["Overview", "Traffic", "Visibility", "Website", "Business"]);
  });
  it("builds breadcrumbs with the sub-tab only when there is one", () => {
    expect(crumbs("ai")).toEqual(["Visibility", "AI answers"]);
    expect(crumbs("business")).toEqual(["Business"]);
    expect(crumbs("activity")).toEqual(["Activity"]);
    expect(crumbs("settings")).toEqual(["Settings"]);
  });
  it("remembers the last sub-tab per main tab", () => {
    expect(openGroup("visibility", {})).toBe("google");
    expect(openGroup("visibility", { visibility: "backlinks" })).toBe("backlinks");
    expect(openGroup("website", { website: "ai" })).toBe("pages");
  });
  it("reads the open view from the path, old addresses too", () => {
    expect(tabFromPath("/clients/abc/searches")).toBe("searches");
    expect(tabFromPath("/clients/abc/scout")).toBe("searches");
    expect(tabFromPath("/clients/abc/rankings")).toBe("google");
    expect(tabFromPath("/clients/abc/log")).toBe("activity");
    expect(tabFromPath("/clients/abc")).toBe("overview");
    expect(tabFromPath("/drafts")).toBeNull();
  });
});
