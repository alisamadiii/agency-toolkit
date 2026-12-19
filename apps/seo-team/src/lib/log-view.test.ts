import { describe, expect, it } from "vitest";
import { counts, layoutLog } from "./log-view";

const row = (day: string, kind: "ok" | "warn" | "note" | "you", title: string) => ({ day, kind, title });

describe("log layout", () => {
  const days = layoutLog([
    row("2026-12-19", "warn", "Profile: 3 features off"), row("2026-12-19", "warn", "Profile: 3 features off"), row("2026-12-19", "ok", "Read the Google numbers"),
    row("2026-12-19", "note", "Website change on Dec 17"), row("2026-12-19", "note", "Website change on Dec 17"),
    row("2026-12-18", "warn", "Profile: 3 features off"), row("2026-12-18", "ok", "Read the Google numbers"),
  ], (r) => r.day, (d) => (d === "2026-12-19" ? "December 19" : d));
  it("shows the same result twice on one day once, with a count, but never merges team notes", () => {
    expect(days[0]!.rows.map((r) => [r.title, r.times])).toEqual([["Profile: 3 features off", 2], ["Read the Google numbers", undefined], ["Website change on Dec 17", undefined], ["Website change on Dec 17", undefined]]);
  });
  it("points an older repeat of a problem to the newest day", () => {
    expect(days[1]!.rows[0]!.stillSameAs).toBe("December 19");
    expect(days[0]!.rows[0]!.stillSameAs).toBeUndefined();
    expect(days[1]!.rows[1]!.stillSameAs).toBeUndefined(); // only problems shrink
  });
  it("counts what each filter would show", () => {
    expect(counts(days)).toEqual({ notes: 2, problems: 2 });
  });
});
