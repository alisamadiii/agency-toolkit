/** The dashboard's "This month" grid. The same rows as the Local SEO "Every month" group, so a tick in one shows in the other. */
export const MONTH_STEPS = [
  { id: "m1", short: "Posts", title: "Post on the Google profile every week", checkedBy: "google" },
  { id: "m2", short: "Photos", title: "Add 5 new photos", checkedBy: "google" },
  { id: "m3", short: "Reviews", title: "Reply to all new reviews", checkedBy: "google" },
  { id: "m4", short: "Map", title: "Check the ranking map", checkedBy: "atlas" },
  { id: "m5", short: "Report", title: "Tell the client how the month went", checkedBy: null },
] as const;
export type MonthStepId = (typeof MONTH_STEPS)[number]["id"];
/** done: green. auto: dashed, not clickable, the app checks it. open: a box you tick. waiting: dashed and faded, Google is not connected. */
export type CellState = "done" | "auto" | "open" | "waiting";

export function cellState(step: (typeof MONTH_STEPS)[number], done: boolean, googleConnected: boolean): CellState {
  if (step.checkedBy === "google" && !googleConnected) return "waiting";
  if (done) return "done";
  return step.checkedBy ? "auto" : "open";
}
/** Only steps nobody checks by themselves can be ticked by hand, here or in Client Hub. */
export const canTick = (step: (typeof MONTH_STEPS)[number]) => step.checkedBy === null;

/** The first day of the month the row belongs to, in the owner's time zone. A new month starts empty, the old one stays saved. */
export function monthKey(now: Date, timeZone = "America/New_York"): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(now);
  const get = (t: string) => p.find((x) => x.type === t)!.value;
  return `${get("year")}-${get("month")}-01`;
}
export function daysLeft(now: Date, timeZone = "America/New_York"): number {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
  const n = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return new Date(Date.UTC(n("year"), n("month"), 0)).getUTCDate() - n("day");
}
