import { describe, expect, it } from "vitest";
import { MONTH_STEPS, canTick, cellState, daysLeft, monthKey } from "../lib/month";

describe("this month", () => {
  const [posts, , , map, report] = MONTH_STEPS;
  it("shows Google steps as waiting until Google is connected, even if marked done", () => {
    expect(cellState(posts, true, false)).toBe("waiting");
    expect(cellState(posts, true, true)).toBe("done");
    expect(cellState(posts, false, true)).toBe("auto");
  });
  it("lets you tick only the report", () => {
    expect(MONTH_STEPS.filter(canTick).map((s) => s.id)).toEqual(["m5"]);
    expect(cellState(report, false, false)).toBe("open");
    expect(cellState(map, false, true)).toBe("auto");
  });
  it("starts a new month at midnight in Florida, not in UTC", () => {
    expect(monthKey(new Date("2027-01-01T03:00:00Z"))).toBe("2026-12-01");
    expect(monthKey(new Date("2027-01-01T06:00:00Z"))).toBe("2027-01-01");
  });
  it("counts the days left", () => {
    expect(daysLeft(new Date("2026-12-18T15:00:00Z"))).toBe(13);
  });
});
