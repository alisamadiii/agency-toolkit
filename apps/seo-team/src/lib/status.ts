export type Priority = "fix_now" | "quick_win" | "when_you_have_time";
export type Status = "needs_you" | "quick_win" | "all_good" | "setting_up";

/** Plain rules, never Claude's opinion, so the same numbers always give the same status. */
export function clientStatus(c: {
  hasData: boolean;
  clicksNow: number;
  clicksBefore: number;
  open: Priority[];
}): Status {
  if (!c.hasData) return "setting_up";
  const lost = c.clicksBefore - c.clicksNow;
  const bigDrop = lost >= 10 && lost / c.clicksBefore >= 0.25; // both, so tiny sites do not raise false alarms
  if (bigDrop || c.open.includes("fix_now")) return "needs_you";
  if (c.open.includes("quick_win")) return "quick_win";
  return "all_good";
}

/** A URL-prefix property counts one address only. After a move to www it silently drops to zero. */
export const isWholeDomain = (property: string) => property.startsWith("sc-domain:");
