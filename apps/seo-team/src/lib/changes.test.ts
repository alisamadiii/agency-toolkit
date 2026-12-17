import { describe, expect, it } from "vitest";
import { changeDays, changeImpact, impactLine, markerSlots, skipInReview, verdict } from "./changes";
import { shiftDay } from "./dates";

const series = (start: string, values: number[]) => new Map(values.map((v, i) => [shiftDay(start, i), v]));

describe("change days", () => {
  it("groups commits by day and numbers them oldest first", () => {
    const d = changeDays([
      { sha: "c", day: "2026-12-08", title: "C", url: "" },
      { sha: "a", day: "2026-12-01", title: "A", url: "" },
      { sha: "b", day: "2026-12-08", title: "B", url: "" },
    ]);
    expect(d.map((x) => [x.day, x.n, x.commits.length])).toEqual([["2026-12-01", 1, 1], ["2026-12-08", 2, 2]]);
  });
});

describe("change impact", () => {
  // 30 days from Nov 16: 2 a day before Dec 1, 4 a day after
  const values = series("2026-11-16", Array.from({ length: 30 }, (_, i) => (i < 15 ? 2 : 4)));
  it("compares 14 days on each side and skips the change day", () => {
    const i = changeImpact(values, "2026-11-30", "2026-11-16", "2026-12-15", []);
    expect(i).toMatchObject({ status: "ready", days: 14, before: 28, after: 56, pct: 100, overlaps: false, partialWeek: false });
  });
  it("falls back to 7 days, then to what both sides have", () => {
    expect(changeImpact(values, "2026-12-07", "2026-11-16", "2026-12-15", [])).toMatchObject({ status: "ready", days: 7 });
    expect(changeImpact(values, "2026-12-10", "2026-11-16", "2026-12-15", [])).toMatchObject({ status: "ready", days: 5, partialWeek: true });
  });
  it("waits for 3 days after the change", () => {
    expect(changeImpact(values, "2026-12-13", "2026-11-16", "2026-12-15", [])).toEqual({ status: "pending", readyOn: "2026-12-17" });
    expect(changeImpact(values, "2026-11-17", "2026-11-16", "2026-12-15", [])).toEqual({ status: "pending", readyOn: null });
  });
  it("flags another change inside the window", () => {
    expect(changeImpact(values, "2026-11-30", "2026-11-16", "2026-12-15", ["2026-12-05"])).toMatchObject({ overlaps: true });
  });
});

describe("verdict", () => {
  const ready = (before: number, after: number) => ({ status: "ready" as const, before, after, days: 14, pct: null, partialWeek: false, overlaps: false });
  it("needs both 5 more and 10% more to call it better", () => {
    expect(verdict(ready(42, 61)).text).toBe("↑ Better");
    expect(verdict(ready(100, 104)).text).toBe("About the same");
    expect(verdict(ready(400, 420)).text).toBe("About the same"); // +20 but only 5%
    expect(verdict(ready(25, 1)).text).toBe("↓ Worse");
    expect(verdict({ status: "pending", readyOn: "2026-12-17" }).text).toBe("Too early to tell. Ready Dec 17");
  });
  it("shows the numbers it used", () => {
    expect(impactLine("Clicks", ready(42, 61))).toBe("Clicks 42 → 61, 14 days each side");
  });
});

describe("chart markers", () => {
  const days = changeDays([
    { sha: "a", day: "2026-12-09", title: "", url: "" },
    { sha: "b", day: "2026-12-14", title: "", url: "" },
    { sha: "c", day: "2026-09-16", title: "", url: "" },
    { sha: "d", day: "2026-09-18", title: "", url: "" },
  ]);
  it("puts a day on its own point for 7 and 28 days", () => {
    expect(markerSlots("7d", "2026-12-08", days).map((s) => s.index)).toEqual([1, 6]);
  });
  it("puts a day on its week for 3 months", () => {
    const s = markerSlots("3m", "2026-09-15", days);
    expect(s[0]).toMatchObject({ index: 0 });
    expect(s[0].days).toHaveLength(2);
    expect(s.at(-1)!.index).toBe(12);
  });
});

describe("review input", () => {
  it("skips files that say nothing about the website", () => {
    expect(skipInReview("pnpm-lock.yaml")).toBe(true);
    expect(skipInReview("public/hero.webp")).toBe(true);
    expect(skipInReview("src/app/menu/page.tsx")).toBe(false);
  });
});
