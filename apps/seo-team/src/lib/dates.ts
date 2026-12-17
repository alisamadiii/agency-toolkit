/** Day strings are 'YYYY-MM-DD'. Math happens in UTC so a day never shifts with the server's time zone. */
export const shiftDay = (day: string, by: number) => {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86_400_000);

const fmt = (day: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(day + "T00:00:00Z"));

/** "Dec 14" */
export const shortDay = (day: string) => fmt(day, { month: "short", day: "numeric" });
/** "December 16" */
export const longDay = (day: string) => fmt(day, { month: "long", day: "numeric" });

/** The owner's wall clock: date, minutes after midnight, and hour. */
export function wallClock(now: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  const hour = +parts.hour, minute = +parts.minute;
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: hour * 60 + minute, hour };
}

/** "Thursday, December 17" in the owner's time zone. */
export const longToday = (now: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", month: "long", day: "numeric" }).format(now);

/** "7:00 AM" from '07:00' or '07:00:00'. */
export function clockLabel(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Good morning" before 12, "Good afternoon" before 18, then "Good evening". */
export const greeting = (hour: number) => (hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
