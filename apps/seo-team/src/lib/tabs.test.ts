import { describe, expect, it } from "vitest";
import { tabFromPath, tabLabel, TABS } from "./tabs";

describe("client tabs", () => {
  it("keeps the design's order", () => {
    expect(TABS.map((t) => t.label)).toEqual(["Overview", "Searches", "Visitors", "Rankings", "Local SEO", "Writing", "Website", "Log", "Business"]);
  });
  it("reads the open tab from the path, old agent addresses too", () => {
    expect(tabFromPath("/clients/abc/searches")).toBe("searches");
    expect(tabFromPath("/clients/abc/scout")).toBe("searches");
    expect(tabFromPath("/clients/abc")).toBe("overview");
    expect(tabFromPath("/drafts")).toBeNull();
    expect(tabLabel("settings")).toBe("Settings");
  });
});
