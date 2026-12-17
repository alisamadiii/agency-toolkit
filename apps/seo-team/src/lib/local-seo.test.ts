import { describe, expect, it } from "vitest";
import type { Details } from "./listings";
import { checklist, fixerChecks, googleChecks, handTick, monthOf, stepById, STEPS, type ChecklistInput, type ListingRow, type ProfileSnapshot } from "./local-seo";

const details: Details = { name: "Riverside Auto", phone: "(904) 555-0142", website: "riversideauto.example", category: "Auto repair shop", place: "418 Harbor Rd, Jacksonville",
  hours: "Mon to Sat, 8 AM to 6 PM", shortText: "Oil changes.", description: "We fix cars.", logo: "Current logo" };

const profile: ProfileSnapshot = {
  month: "2026-12", title: "Riverside Auto", phone: "(904) 555-0142", websiteUri: "https://riversideauto.example/", description: null, primaryCategory: "Auto repair shop",
  address: "418 Harbor Rd, Jacksonville", serviceArea: null, hours: "Mon–Sat, 8 AM–6 PM", services: 0, verified: true, photos: 6, photosThisMonth: 1,
  postDays: [2, 9], actionLinks: [], reviews: { total: 64, rating: 4.6, waiting: 3, waitingOver2Days: 3, waitingThisMonth: 1 }, mapsUri: null, errors: [],
};

const base = (over: Partial<ChecklistInput> = {}): ChecklistInput => ({
  today: "2026-12-14", googleConnected: true, profile, details, fixer: null, listings: [], marks: new Map(), ...over,
});

describe("Google steps", () => {
  it("ticks what Google shows and explains what is missing", () => {
    const g = googleChecks(profile, details, "2026-12-14");
    expect(g.g1).toEqual({ done: true, found: null });
    expect(g.g3).toEqual({ done: true, found: null });
    expect(g.g5).toEqual({ done: false, found: "No services on Google yet." });
    expect(g.g7).toEqual({ done: false, found: "6 of 10 photos." });
    expect(g.g8).toEqual({ done: false, found: "The website is linked. There is no booking link." });
    expect(g.r3).toEqual({ done: false, found: "3 reviews are waiting." });
  });
  it("names the difference when the title is not the registered name", () => {
    expect(googleChecks({ ...profile, title: "Riverside Auto Jacksonville Brakes" }, details, "2026-12-14").g3?.done).toBe(false);
  });
  it("needs a post in every week so far", () => {
    expect(googleChecks(profile, details, "2026-12-14").m1).toEqual({ done: true, found: "2 of 2 weeks with a post." });
    expect(googleChecks(profile, details, "2026-12-15").m1?.done).toBe(false);
  });
  it("never uses last month's counts for this month's steps", () => {
    const g = googleChecks({ ...profile, month: "2026-11" }, details, "2026-12-01");
    expect([g.m1, g.m2, g.m3]).toEqual([null, null, null]);
  });
  it("waits when a part could not be read", () => {
    expect(googleChecks({ ...profile, photos: null, reviews: null }, details, "2026-12-14")).toMatchObject({ g7: null, r3: null });
  });
});

describe("Fixer steps", () => {
  it("checks schema on every page, the footer and phone speed", () => {
    const f = fixerChecks({ pages: 5, schemaPages: 5, footer: "Riverside Auto · 904.555.0142 · Jacksonville", phoneSeconds: 5.1 }, details);
    expect(f.w2?.done).toBe(true);
    expect(f.w3?.done).toBe(true);
    expect(f.w5).toEqual({ done: false, found: "5.1 seconds on a phone." });
    expect(f.w6).toBeNull();
  });
  it("says which part of the footer is missing", () => {
    expect(fixerChecks({ pages: 1, schemaPages: 0, footer: "Riverside Auto", phoneSeconds: null }, details).w3).toEqual({ done: false, found: "The footer has no phone." });
  });
});

describe("the checklist", () => {
  const jax: ListingRow = { id: "1", site: "Jax Chamber", url: null, status: "live", says: { ...details, phone: "(904) 555-0107" }, sentOn: null, readOn: "2026-12-07" };
  const yelp: ListingRow = { id: "2", site: "Yelp", url: null, status: "live", says: details, sentOn: null, readOn: "2026-12-07" };
  const bbb: ListingRow = { id: "3", site: "BBB", url: null, status: "sent", says: {}, sentOn: "2026-12-09", readOn: null };

  it("counts 29 steps plus one for each listing", () => {
    const c = checklist(base({ listings: [jax, yelp, bbb] }));
    expect(STEPS).toHaveLength(29);
    expect(c.total).toBe(32);
  });
  it("puts an old phone first, and Mark as fixed moves on", () => {
    const before = checklist(base({ listings: [jax, yelp] }));
    expect(before.next).toMatchObject({ title: "Fix the old phone on Jax Chamber", button: "Compare listings" });
    const after = checklist(base({ listings: [{ ...jax, says: details }, yelp] }));
    expect(after.done).toBe(before.done + 2); // l2 and the Jax Chamber listing
    expect(after.next.title).not.toContain("Jax Chamber");
  });
  it("never counts a listing nobody has read", () => {
    const c = checklist(base({ listings: [{ ...yelp, says: {} }] }));
    expect(c.groups.find((g) => g.id === "listings")!.steps.find((x) => x.id === "l2")!.state).toBe("auto");
    expect(c.done).toBe(checklist(base()).done);
  });
  it("only your steps can be ticked by hand, and self-checked steps ignore a stored tick", () => {
    const marks = new Map([["r1", { done: true, note: null }], ["g7", { done: true, note: null }]]);
    const steps = checklist(base({ marks })).groups.flatMap((g) => g.steps);
    expect(steps.find((x) => x.id === "r1")!.state).toBe("done");
    expect(steps.find((x) => x.id === "g7")!.state).toBe("auto");
  });
  it("waits for Google when it is not connected", () => {
    const c = checklist(base({ googleConnected: false, profile: null }));
    const g = c.groups[0]!;
    expect(g.sub).toBe("Connect Google to check these");
    expect(g.steps.every((x) => x.state === "waiting")).toBe(true);
  });
  it("skips steps that wait and offers the right button", () => {
    const c = checklist(base({ details, listings: [yelp] }));
    expect(c.next).toMatchObject({ title: "Every service is listed", button: "Open Google profile" });
  });
  it("keeps each month apart", () => {
    expect(monthOf("2027-01-01")).toBe("2027-01-01");
    expect(monthOf("2026-12-31")).toBe("2026-12-01");
  });
  it("lets you tick the monthly steps by hand until Google is connected", () => {
    const marks = new Map([["m2", { done: true, note: null }], ["m4", { done: true, note: null }], ["g7", { done: true, note: null }]]);
    const off = checklist(base({ googleConnected: false, profile: null, marks })).groups.flatMap((g) => g.steps);
    const get = (steps: typeof off, id: string) => steps.find((x) => x.id === id)!;
    expect([get(off, "m1").state, get(off, "m1").tickable]).toEqual(["open", true]);
    expect(get(off, "m2").state).toBe("done");
    expect(get(off, "m4")).toMatchObject({ state: "done", tickable: true });
    expect(get(off, "g7")).toMatchObject({ state: "waiting", tickable: false });
    const on = checklist(base({ marks })).groups.flatMap((g) => g.steps);
    expect(get(on, "m2")).toMatchObject({ state: "auto", tickable: false }); // Google says 1 of 5: the old hand tick does not count
    expect(handTick(stepById("m3")!, true)).toBe(false);
    expect(handTick(stepById("r4")!, false)).toBe(false);
  });
});
