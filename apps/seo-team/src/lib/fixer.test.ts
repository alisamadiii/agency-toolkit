import { describe, expect, it } from "vitest";
import { blockedBy, canonicalOf, duplicates, footerText, hasLocalBusiness, hasNoindex, internalLinks, isCopy, ogImageOf, pageIssues, pageParts, robotsRules, robotsText, sitemapLocs } from "./fixer";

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

describe("titles and headings", () => {
  const url = "https://www.x.com/menu";
  it("reads the parts of a page", () => {
    const p = pageParts('<title>Menu | X</title><meta content="Our menu" name="description"><link rel="canonical" href="/menu"><h1>Menu</h1>', new URL(url));
    expect(p).toEqual({ title: "Menu | X", description: "Our menu", h1: 1, canonical: url });
    expect(pageIssues(p, url)).toEqual([]);
  });
  it("names what is missing or wrong", () => {
    const p = pageParts("<title></title><h1>a</h1><h1>b</h1>", new URL(url));
    expect(pageIssues(p, url)).toEqual(["No page title", "No description", "2 main headings (h1), there should be one", "No canonical tag"]);
    expect(pageIssues({ title: "x".repeat(70), description: "d", h1: 1, canonical: "https://www.x.com/" }, url)).toEqual([
      "Title is 70 characters, Google shows about 60", "Canonical points to another page: https://www.x.com/",
    ]);
  });
  it("keeps an apostrophe inside a double-quoted description", () => {
    expect(pageParts(`<meta name="description" content="Bunny's Donut Shop, Bowden Rd">`, new URL(url)).description).toBe("Bunny's Donut Shop, Bowden Rd");
  });
  it("finds titles used twice", () => {
    expect(duplicates([{ url: "/a", title: "T", description: "1" }, { url: "/b", title: "T", description: "2" }])).toEqual([
      { url: "/a", issue: "Same title as 1 other page" }, { url: "/b", issue: "Same title as 1 other page" },
    ]);
  });
});

describe("local business checks", () => {
  it("finds business details in JSON-LD, nested or in a graph", () => {
    expect(hasLocalBusiness('<script type="application/ld+json">{"@type":"Bakery","name":"B"}</script>')).toBe(true);
    expect(hasLocalBusiness('<script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":["Organization"],"address":{},"telephone":"1"}]}</script>')).toBe(true);
    expect(hasLocalBusiness('<script type="application/ld+json">{"@type":"WebSite"}</script><script type="application/ld+json">{bad</script>')).toBe(false);
  });
  it("reads the footer text, with phone links", () => {
    expect(footerText('<footer><p>Bunny&#39;s Donut Shop</p><a href="tel:+19045550142">Call us</a><script>x()</script></footer>')).toBe("Bunny's Donut Shop +19045550142 Call us");
    expect(footerText("<main>no footer</main>")).toBeNull();
  });
});

describe("pages tab tags", () => {
  const base = new URL("https://shop.example/brakes");
  it("joins robots meta tags and the header", () => {
    expect(robotsText('<meta name="robots" content="noindex, follow"><meta name="googlebot" content="nosnippet">', "noarchive")).toBe("noindex, follow, nosnippet, noarchive");
    expect(robotsText("<p>hi</p>", "")).toBe("");
  });
  it("reads og:image as an absolute address", () => {
    expect(ogImageOf('<meta property="og:image" content="/img/share.jpg">', base)).toBe("https://shop.example/img/share.jpg");
    expect(ogImageOf('<meta content="https://cdn.example/a.png" property="og:image">', base)).toBe("https://cdn.example/a.png");
    expect(ogImageOf('<meta property="og:image:width" content="1200">', base)).toBeNull();
  });
});
