import { wallClock } from "./dates";

export const COLLECT_LEAD_MINUTES = 90;

const minutesOf = (time: string) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; };

/**
 * The morning collection starts 90 minutes before report time, in the owner's time zone.
 * `day` is the owner's date, used as runs.for_day, so a restart never repeats a finished client.
 */
export function collectWindow(now: Date, timeZone: string, reportTime: string) {
  const clock = wallClock(now, timeZone);
  const start = (minutesOf(reportTime) - COLLECT_LEAD_MINUTES + 1440) % 1440;
  return { day: clock.day, due: clock.minutes >= start };
}
