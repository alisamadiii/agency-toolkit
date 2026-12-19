import { groupRepeats, type LogEntry } from "./log-words";

/** What the Log page needs to lay out one row. */
export type ViewRow<T> = T & { times?: number; stillSameAs?: string };
export type Filter = "all" | "notes" | "problems";
export const inFilter = (kind: string, f: Filter) => f === "all" || (f === "notes" ? kind === "note" : kind === "warn");

/**
 * Days newest first. On one day, the same result twice is one row with a count (team notes never merge). On an
 * older day, a problem that shows again on a newer day shrinks to a pointer to the newest one.
 */
export function layoutLog<T extends { kind: LogEntry["kind"]; title: string }>(rows: T[], dayOf: (r: T) => string, label: (day: string) => string) {
  const byDay = new Map<string, T[]>();
  for (const r of rows) byDay.set(dayOf(r), [...(byDay.get(dayOf(r)) ?? []), r]);
  const newest = new Map<string, string>(); // problem title -> the newest day it shows on
  return [...byDay].map(([day, list]) => {
    const merged = groupRepeats(list as unknown as LogEntry[]) as unknown as ViewRow<T>[];
    for (const r of merged) {
      if (r.kind !== "warn") continue;
      const first = newest.get(r.title);
      if (first) r.stillSameAs = label(first); else newest.set(r.title, day);
    }
    return { day, rows: merged };
  });
}

export function counts<T extends { kind: string }>(days: { rows: T[] }[]) {
  const all = days.flatMap((d) => d.rows);
  return { notes: all.filter((r) => r.kind === "note").length, problems: all.filter((r) => r.kind === "warn").length };
}
