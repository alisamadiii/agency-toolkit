import { describe, expect, it, vi } from "vitest";
import { getOnly, hoursText, sumPerformance } from "./business";

describe("Google Business Profile helper", () => {
  it("refuses anything but GET, before a request is made", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}"));
    const get = getOnly(async () => "token", fetchImpl);
    for (const method of ["POST", "PATCH", "PUT", "DELETE", "post"])
      await expect(get("https://mybusiness.googleapis.com/v4/x", { method })).rejects.toThrow(/read only/);
    expect(fetchImpl).not.toHaveBeenCalled();
    await get("https://mybusiness.googleapis.com/v4/x");
    expect(fetchImpl).toHaveBeenCalledWith("https://mybusiness.googleapis.com/v4/x", expect.objectContaining({ method: "GET" }));
  });

  it("joins days with the same hours", () => {
    const p = (openDay: string, o: number, c: number) => ({ openDay, openTime: { hours: o }, closeTime: { hours: c } });
    expect(hoursText(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"].map((d) => p(d, 8, 18)))).toBe("Mon to Sat, 8 AM to 6 PM");
    expect(hoursText([p("MONDAY", 6, 13), p("SUNDAY", 7, 12)])).toBe("Mon, 6 AM to 1 PM; Sun, 7 AM to 12 PM");
  });

  it("compares the same days in both months, up to the last day Google has", () => {
    const v = (month: number, day: number, value?: string) => ({ date: { year: 2026, month, day }, ...(value === undefined ? {} : { value }) });
    const series = [
      { dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_MAPS", timeSeries: { datedValues: [v(11, 1, "10"), v(11, 2, "10"), v(11, 20, "99"), v(12, 1, "5"), v(12, 2, "7"), v(12, 3)] } },
      { dailyMetric: "CALL_CLICKS", timeSeries: { datedValues: [v(11, 2, "1"), v(12, 2, "3")] } },
    ];
    expect(sumPerformance(series, 2026, 12)).toEqual({ views: [12, 20], calls: [3, 1], siteClicks: [0, 0], lastDay: "2026-12-02" });
    expect(sumPerformance([], 2026, 12)).toBeNull();
  });
});
