import { describe, expect, it } from "vitest";
import { bestRedirect, changesOf, deadTargets, topSites } from "./backlinks";

describe("backlinks", () => {
  it("lists top sites with whether they count for Google, and never a score", () => {
    const t = topSites([{ domain: "www.jaxdaily.com", backlinks: 4, first_seen: "2025-03-02 10:00:00 +00:00", referring_pages: 3, referring_pages_nofollow: 3 },
      { domain: "yelp.com", backlinks: 1, first_seen: null, referring_pages: 1, referring_pages_nofollow: 0 }]);
    expect(t).toEqual([{ site: "jaxdaily.com", links: 4, since: "2025-03-02", counts: false }, { site: "yelp.com", links: 1, since: null, counts: true }]);
    expect(Object.keys(t[0]!)).not.toContain("rank");
  });
  it("keeps one change per site, counting when any of its links is followed", () => {
    expect(changesOf([{ domain_from: "a.com", url_to: "https://s.com/menu/", dofollow: false }, { domain_from: "a.com", url_to: "https://s.com/", dofollow: true }, { domain_from: "b.com" }]))
      .toEqual([{ site: "a.com", target: "/menu", counts: true }]);
  });
  it("groups links to dead pages and picks the closest live page", () => {
    const live = ["/", "/brake-repair", "/oil-change", "/tires"];
    expect(bestRedirect("/brakes-special", live)).toBe("/brake-repair");
    expect(bestRedirect("/old-specials", live)).toBeNull();
    expect(deadTargets([{ domain_from: "a.com", url_to: "https://s.com/oil-change-coupon" }, { domain_from: "b.com", url_to: "https://s.com/oil-change-coupon/" }, { domain_from: "a.com", url_to: "https://s.com/x" }], live))
      .toEqual([{ path: "/oil-change-coupon", sites: 2, to: "/oil-change" }, { path: "/x", sites: 1, to: null }]);
  });
});
