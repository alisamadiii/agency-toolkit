import { describe, expect, it } from "vitest";
import { cellState, isReady, sameValue, score, wordDiff, type Details } from "../lib/listings";

const mine: Details = { name: "Riverside Auto", phone: "(904) 555-0142", website: "riversideauto.example", category: "Auto repair shop", place: "418 Harbor Rd, Jacksonville",
  hours: "Mon to Sat, 8 AM to 6 PM", shortText: "Oil changes, brakes and check engine lights.", description: "We fix cars.", logo: "current" };

describe("listings", () => {
  it("ignores how a phone number is written", () => {
    expect(sameValue("phone", mine.phone, "+1 904-555-0142")).toBe(true);
    expect(sameValue("phone", mine.phone, "(904) 555-0107")).toBe(false);
  });
  it("ignores https and a last slash, but not www", () => {
    expect(sameValue("website", mine.website, "https://riversideauto.example/")).toBe(true);
    expect(sameValue("website", mine.website, "www.riversideauto.example")).toBe(false);
  });
  it("tells old, different, empty, not used and not read apart", () => {
    const says = { phone: "(904) 555-0107", category: "Automotive", logo: "", hours: null };
    expect((["phone", "category", "logo", "hours", "name"] as const).map((f) => cellState(f, mine, says))).toEqual(["old", "different", "missing", "not_used", "unknown"]);
  });
  it("leaves out fields that do not count", () => {
    expect(score(mine, { ...mine, hours: null, phone: "(904) 555-0107" })).toEqual({ same: 7, of: 8, old: 1 });
  });
  it("never calls a listing ready when nobody has read it", () => {
    expect(isReady("live", mine, {})).toBe(false);
    expect(isReady("live", mine, mine)).toBe(true);
    expect(isReady("sent", mine, mine)).toBe(false);
  });
  it("marks only the words that differ", () => {
    const [a, b] = wordDiff("oil changes, brakes and lights", "oil changes, and lights");
    expect(a.filter((w) => w.only).map((w) => w.text)).toEqual(["brakes"]);
    expect(b.some((w) => w.only)).toBe(false);
  });
});
