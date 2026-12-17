import { describe, expect, it } from "vitest";
import { blockedBy, canonicalOf, hasNoindex, internalLinks, isCopy, robotsRules, sitemapLocs } from "./fixer";

describe("robots.txt", () => {
  const txt = "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /cart\n\nUser-agent: GPTBot\nDisallow: /secret";
  it("reads the group that applies to Google", () => {
    expect(robotsRules(txt)).toEqual(["/api/", "/cart"]);
    expect(robotsRules("User-agent: Googlebot\nDisallow: /x\nUser-agent: *\nDisallow: /")).toEqual(["/x"]);
  });
  it("matches paths like Google, with * and $", () => {
    expect(blockedBy("/cart/1", ["/cart"])).toBe("/cart");
    expect(blockedBy("/menu", ["/api/", "/cart"])).toBeNull();
    expect(blockedBy("/a?lightbox=1", ["*?lightbox="])).toBe("*?lightbox=");
    expect(blockedBy("/page.php", ["/*.php$"])).toBe("/*.php$");
    expect(blockedBy("/page.php5", ["/*.php$"])).toBeNull();
  });
});

describe("page checks", () => {
  it("finds noindex in the tag or the header", () => {
    expect(hasNoindex('<meta content="noindex, follow" name="robots">', "")).toBe(true);
    expect(hasNoindex('<meta name="robots" content="index, follow">', "")).toBe(false);
    expect(hasNoindex("", "noindex")).toBe(true);
  });
  it("reads the canonical", () => {
    expect(canonicalOf('<link href="/menu" rel="canonical">', new URL("https://www.x.com/menu?a=1"))).toBe("https://www.x.com/menu");
  });
  it("reads a sitemap and its index", () => {
    expect(sitemapLocs("<urlset><url><loc>https://x.com/a?b=1&amp;c=2</loc></url></urlset>")).toEqual({ locs: ["https://x.com/a?b=1&c=2"], index: false });
    expect(sitemapLocs("<sitemapindex><sitemap><loc>https://x.com/s1.xml</loc></sitemap></sitemapindex>").index).toBe(true);
  });
  it("keeps only links to pages on the same host", () => {
    const html = '<a href="/menu">M</a><a href="#top">T</a><a href="https://other.com/x">O</a><a href="tel:1">P</a><a href="/logo.png">L</a><a href="/menu#order">M2</a>';
    expect(internalLinks(html, new URL("https://www.x.com/"))).toEqual(["https://www.x.com/menu"]);
  });
});

describe("copies of the site", () => {
  it("flags an old site that is live, indexable and points to itself", () => {
    expect(isCopy({ status: 200, finalHost: "shop.x.com", noindex: false, canonical: "https://shop.x.com" }, "www.x.com")).not.toBeNull();
  });
  it("leaves redirects, noindex and canonicals to the real site alone", () => {
    expect(isCopy({ status: 200, finalHost: "www.x.com", noindex: false, canonical: null }, "www.x.com")).toBeNull();
    expect(isCopy({ status: 200, finalHost: "shop.x.com", noindex: true, canonical: null }, "www.x.com")).toBeNull();
    expect(isCopy({ status: 200, finalHost: "shop.x.com", noindex: false, canonical: "https://www.x.com/" }, "www.x.com")).toBeNull();
    expect(isCopy({ status: 404, finalHost: "shop.x.com", noindex: false, canonical: null }, "www.x.com")).toBeNull();
  });
});
