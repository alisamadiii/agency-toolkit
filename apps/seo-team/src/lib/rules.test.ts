import { describe, expect, it } from "vitest";
import { clockLabel, greeting, wallClock } from "./dates";
import { canCompare, gaPoints, gscView, niceMax, pointLabels } from "./metrics";
import { countryName, deviceName } from "./names";
import { isPrivateAddress, onDomain } from "./safe-url";
import { collectWindow } from "./schedule";
import { makeSession, readSession } from "./session";
import { lockedUntil } from "./sign-in-lock";
import { addNote, betterProperty, defaultChoice, domainOf, pairSites, propertyMismatch, propertyOptions, rankRepos } from "./sites";
import { groupSources, sourceName } from "./sources";
import { changeSentence, move, seenSentence, positionMove, shortMove, teamSummary, visitorsSentence } from "./words";

const day = (d: string, clicks: number, impressions: number, position: number) => ({ day: d, clicks, impressions, position });

describe("Search Console view", () => {
  // 14 days ending Dec 14: before is Dec 1-7, now is Dec 8-14
  const rows = Array.from({ length: 14 }, (_, i) => day(`2026-12-${String(i + 1).padStart(2, "0")}`, i < 7 ? 9 : 6, 100, i < 7 ? 10 : 12));
  const v = gscView(rows, "7d", "2026-12-14");
  it("adds clicks for each period, and never across the line", () => {
    expect(v.now.clicks).toBe(42);
    expect(v.before?.clicks).toBe(63);
    expect(v.points.clicks.now).toEqual(Array(7).fill(6));
  });
  it("weights position by times seen and works out the click rate from totals", () => {
    expect(v.now.position).toBe(12);
    expect(v.now.ctr).toBeCloseTo(6);
  });
  it("refuses to compare when the data does not reach the period before", () => {
    expect(gscView(rows.slice(3), "7d", "2026-12-14").before).toBeNull();
    expect(canCompare(null, "7d", "2026-12-14")).toBe(false);
  });
  it("keeps the last known position on a day nobody saw the site", () => {
    const gap = [day("2026-12-08", 1, 10, 5), day("2026-12-10", 1, 10, 7)];
    expect(gscView(gap, "7d", "2026-12-14").points.position.now).toEqual([5, 5, 7, 7, 7, 7, 7]);
  });
  it("labels points by day, or by week for 3 months", () => {
    expect(pointLabels("7d", "2026-12-08")[0]).toBe("Dec 8");
    expect(pointLabels("3m", "2026-09-15")).toHaveLength(13);
    expect(pointLabels("3m", "2026-09-15")[0]).toBe("Week of Sep 15");
  });
});

describe("Analytics points", () => {
  it("counts a day with no key events as 0 on the line only", () => {
    const g = gaPoints([{ day: "2026-12-14", visitors: 5, leads: null }], "7d", "2026-12-14");
    expect(g.visitors.now.at(-1)).toBe(5);
    expect(g.leads.now.at(-1)).toBe(0);
  });
});

describe("chart top", () => {
  it("rounds up to a plain number", () => {
    expect(niceMax([12, 3])).toBe(15);
    expect(niceMax([0])).toBe(1);
    expect(niceMax([27])).toBe(30);
    expect(niceMax([410])).toBe(500);
  });
});

describe("words", () => {
  it("says which way a number moved, with the word and sign beside the color", () => {
    expect(move(42, 61)).toEqual({ text: "Down from 61", tone: "down" });
    expect(move(64, 60)).toEqual({ text: "Up from 60", tone: "up" });
    expect(move(5, 5).text).toBe("Same as before");
    expect(move(5, null).text).toBe("Not enough days to compare yet");
    expect(shortMove(144, 156).text).toBe("↓ from 156");
    expect(shortMove(4, 4).text).toBe("No change");
  });
  it("treats a lower position as better", () => {
    expect(positionMove(13.4, 11)).toEqual({ text: "Worse than 11", tone: "down" });
    expect(positionMove(8.2, 9.6)).toEqual({ text: "Better than 9.6", tone: "up" });
  });
  it("writes Sunny's dashboard line from the statuses", () => {
    expect(teamSummary([
      { name: "Riverside Auto", status: "needs_you" },
      { name: "Palm Donuts", status: "quick_win" },
      { name: "Oakleaf Landscaping", status: "all_good" },
    ])).toBe("Riverside Auto needs you today. Palm Donuts has a quick win, and Oakleaf Landscaping is fine.");
    expect(teamSummary([{ name: "A", status: "all_good" }, { name: "B", status: "all_good" }])).toBe("Nobody needs you today. A and B are fine.");
    expect(teamSummary([{ name: "A", status: "needs_you" }, ...Array.from({ length: 27 }, (_, i) => ({ name: `C${i}`, status: "setting_up" as const }))]))
      .toBe("A needs you today. 27 clients are still setting up.");
  });
  it("builds sentences only from the numbers it is given", () => {
    expect(changeSentence("Google clicks", 42, 61, "7d")).toBe("Google clicks are down from 61 to 42 this week.");
    expect(seenSentence("Riverside Auto", 2140, 2480, "7d")).toBe("Riverside Auto was seen less this week: 2,140 times, down from 2,480.");
    expect(visitorsSentence(118, 150, "Google search", "7d")).toBe("118 people visited this week, down from 150. Google search brought the most.");
  });
});

describe("sources", () => {
  it("shows Google Maps only when the link is tagged", () => {
    expect(sourceName({ source: "google", medium: "organic", campaign: "maps" })).toBe("Google Maps");
    expect(sourceName({ source: "google", medium: "organic", campaign: "(not set)" })).toBe("Google search");
    expect(sourceName({ source: "(direct)", medium: "(none)", campaign: "" })).toBe("Typed the address");
    expect(sourceName({ source: "m.facebook.com", medium: "referral", campaign: "" })).toBe("Facebook");
  });
  it("adds rows with the same plain name, largest first", () => {
    expect(groupSources([
      { source: "google", medium: "organic", campaign: "(organic)", visitors: 30 },
      { source: "google", medium: "organic", campaign: "maps", visitors: 31 },
      { source: "google", medium: "organic", campaign: "(not set)", visitors: 14 },
    ])).toEqual([{ source: "Google search", visitors: 44 }, { source: "Google Maps", visitors: 31 }]);
  });
});

describe("Add a client", () => {
  it("reads a domain from any kind of property", () => {
    expect(domainOf("sc-domain:Example.com")).toBe("example.com");
    expect(domainOf("https://www.example.com/")).toBe("example.com");
    expect(domainOf("nonsense")).toBeNull();
  });
  it("pairs Search Console and Analytics by domain, whole domain first, and skips clients", () => {
    const found = pairSites([
      { kind: "gsc", id: "https://www.harbor.com/", name: "", url: null },
      { kind: "gsc", id: "sc-domain:harbor.com", name: "", url: null },
      { kind: "ga", id: "properties/1", name: "Harbor Plumbing website", url: "https://harbor.com" },
      { kind: "gsc", id: "sc-domain:riverside.com", name: "", url: null },
    ], ["riverside.com"]);
    expect(found).toHaveLength(1);
    expect(found[0].name).toBe("Harbor Plumbing");
    expect(found[0].gsc[0].id).toBe("sc-domain:harbor.com");
  });
  it("warns about a property that covers one address", () => {
    expect(addNote("https://harbor.com/", "properties/1").tone).toBe("amber");
    expect(addNote("sc-domain:harbor.com", "properties/1")).toEqual({ text: "✓ Both are connected.", tone: "green" });
    expect(addNote(null, null).tone).toBe("amber");
  });
});

describe("property that watches the old address", () => {
  it("notices a site that moved to www", () => {
    expect(propertyMismatch("https://bunnysdonutshop.com/", "https://www.bunnysdonutshop.com/")).toBe("https://www.bunnysdonutshop.com/");
    expect(propertyMismatch("https://www.bunnysdonutshop.com/", "https://www.bunnysdonutshop.com/menu")).toBeNull();
    expect(propertyMismatch("sc-domain:bunnysdonutshop.com", "https://www.bunnysdonutshop.com/")).toBeNull();
  });
  it("prefers the whole domain, then the live address", () => {
    expect(betterProperty(["https://bunnysdonutshop.com/", "sc-domain:bunnysdonutshop.com"], "bunnysdonutshop.com", "https://www.bunnysdonutshop.com/")).toBe("sc-domain:bunnysdonutshop.com");
    expect(betterProperty(["https://bunnysdonutshop.com/", "https://www.bunnysdonutshop.com/"], "bunnysdonutshop.com", "https://www.bunnysdonutshop.com/")).toBe("https://www.bunnysdonutshop.com/");
    expect(betterProperty(["https://bunnysdonutshop.com/"], "bunnysdonutshop.com", "https://www.bunnysdonutshop.com/")).toBeNull();
  });
});

describe("property choices", () => {
  const sites = [
    { kind: "gsc" as const, id: "sc-domain:alisamadii.com", name: "", url: null },
    { kind: "gsc" as const, id: "https://www.jax.com/", name: "", url: null },
    { kind: "ga" as const, id: "properties/1", name: "Web Agency", url: "https://agency.alisamadii.com", account: "Ali Samadi" },
    { kind: "ga" as const, id: "properties/2", name: "Portfolio", url: "https://alisamadii.com", account: "Ali Samadii LLC" },
  ];
  it("offers a parent Domain property for a subdomain, and every other property too", () => {
    const g = propertyOptions("gsc", "agency.alisamadii.com", sites);
    expect(g.matches.map((o) => o.label)).toEqual(["alisamadii.com (whole domain, includes agency.alisamadii.com)"]);
    expect(g.others.map((o) => o.id)).toEqual(["https://www.jax.com/"]);
    expect(defaultChoice(g)).toBe(""); // covering is not an exact match: the owner picks
  });
  it("lists Analytics with a different name under all other properties, with its account", () => {
    const g = propertyOptions("ga", "agency.alisamadii.com", sites);
    expect(g.matches.map((o) => o.id)).toEqual(["properties/1"]);
    expect(g.others[0].label).toBe("Portfolio · Ali Samadii LLC · alisamadii.com (2)");
    expect(defaultChoice(g)).toBe("properties/1");
  });
  it("never guesses between two exact matches", () => {
    const two = [...sites, { kind: "ga" as const, id: "properties/3", name: "Web Agency copy", url: "https://agency.alisamadii.com", account: "x" }];
    expect(defaultChoice(propertyOptions("ga", "agency.alisamadii.com", two))).toBe("");
  });
});

describe("repo choices", () => {
  const repos = [
    { fullName: "ali-web-agency/bunny-donuts-khai-38405111", homepage: null },
    { fullName: "ali-web-agency/dad-portfolio-ccb89cae", homepage: null },
    { fullName: "alisamadiii/Portfolio", homepage: "https://alisamadii.com" },
  ];
  it("never matches on the org name every repo shares", () => {
    const r = rankRepos(repos, "agency.alisamadii.com");
    expect(r.filter((x) => x.match).map((x) => x.fullName)).toEqual([]);
  });
  it("matches the repo name or its homepage", () => {
    expect(rankRepos(repos, "alisamadii.com")[0]).toEqual({ fullName: "alisamadiii/Portfolio", match: true });
    expect(rankRepos([{ fullName: "o/bunnysdonutshop-site", homepage: null }, ...repos], "www.bunnysdonutshop.com")[0].match).toBe(true);
    const bunny = rankRepos(repos, "www.bunnysdonutshop.com");
    expect(bunny[0]).toEqual({ fullName: "ali-web-agency/bunny-donuts-khai-38405111", match: true });
    expect(bunny.filter((x) => x.match)).toHaveLength(1);
  });
});

describe("sign-in lock", () => {
  const at = (m: number) => new Date(Date.UTC(2026, 11, 17, 7, m));
  it("locks for 15 minutes after the fifth wrong try in 15 minutes", () => {
    const fails = [0, 1, 2, 3, 4].map(at);
    expect(lockedUntil(fails.slice(0, 4), at(5))).toBeNull();
    expect(lockedUntil(fails, at(5))?.toISOString()).toBe(at(19).toISOString());
    expect(lockedUntil(fails, at(19))).toBeNull();
  });
  it("does not lock for tries spread over more than 15 minutes", () => {
    expect(lockedUntil([0, 5, 10, 15, 20].map(at), at(21))).toBeNull();
  });
});

describe("session cookie", () => {
  const secret = "x".repeat(40);
  it("accepts its own signature until it expires", async () => {
    const s = await makeSession(secret, 0);
    expect(await readSession(secret, s.value, 1000)).toBe(true);
    expect(await readSession(secret, s.value, s.expires.getTime() + 1)).toBe(false);
    expect(await readSession("y".repeat(40), s.value, 1000)).toBe(false);
    expect(await readSession(secret, s.value.replace(/.$/, "A"), 1000)).toBe(false);
  });
});

describe("schedule", () => {
  it("starts collecting 90 minutes before report time in the owner's zone", () => {
    expect(collectWindow(new Date("2026-12-17T10:29:00Z"), "America/New_York", "07:00")).toEqual({ day: "2026-12-17", due: false });
    expect(collectWindow(new Date("2026-12-17T10:30:00Z"), "America/New_York", "07:00")).toEqual({ day: "2026-12-17", due: true });
  });
  it("tells the time in words", () => {
    expect(clockLabel("07:00:00")).toBe("7:00 AM");
    expect(greeting(11)).toBe("Good morning");
    expect(greeting(12)).toBe("Good afternoon");
    expect(greeting(18)).toBe("Good evening");
    expect(wallClock(new Date("2026-12-17T04:00:00Z"), "America/New_York").day).toBe("2026-12-16");
  });
});

describe("safe fetching", () => {
  it("refuses private addresses", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "172.20.1.1", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1"]) expect(isPrivateAddress(ip)).toBe(true);
    expect(isPrivateAddress("93.184.216.34")).toBe(false);
  });
  it("stays on the client's domain", () => {
    expect(onDomain(new URL("https://www.harbor.com/x"), "harbor.com")).toBe(true);
    expect(onDomain(new URL("https://harbor.com.evil.io/"), "harbor.com")).toBe(false);
    expect(onDomain(new URL("file:///etc/passwd"), "harbor.com")).toBe(false);
  });
});

describe("names", () => {
  it("uses plain names", () => {
    expect(deviceName("MOBILE")).toBe("Phone");
    expect(countryName("usa")).toBe("United States");
  });
});
