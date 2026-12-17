import "server-only";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { clientDetails, connections, listings, localSteps, profileState, runs, siteChecks } from "@/db/schema";
import { getSettings, type Client } from "./data";
import { wallClock } from "./dates";
import type { Details, Says } from "./listings";
import { checklist, detailsFromProfile, isMonthly, monthOf, stepById, type ListingRow, type LocalFound, type ProfileSnapshot } from "./local-seo";

export type Activity = { face: "fixer" | "atlas" | "local" | null; text: string; at: Date };

/** Everything the Local SEO page shows for one client, in one go. */
export async function localFor(c: Client) {
  const s = await getSettings();
  const today = wallClock(new Date(), s.timeZone).day;
  const month = monthOf(today);
  const [[d], [p], [check], rows, marks, [biz], [lastProfile]] = await Promise.all([
    db.select().from(clientDetails).where(eq(clientDetails.clientId, c.id)),
    db.select().from(profileState).where(eq(profileState.clientId, c.id)),
    db.select({ local: siteChecks.local, checkedAt: siteChecks.checkedAt }).from(siteChecks).where(eq(siteChecks.clientId, c.id)).orderBy(desc(siteChecks.checkedAt)).limit(1),
    db.select().from(listings).where(eq(listings.clientId, c.id)).orderBy(listings.site),
    db.select().from(localSteps).where(and(eq(localSteps.clientId, c.id), or(isNull(localSteps.forMonth), eq(localSteps.forMonth, month)))),
    db.select().from(connections).where(eq(connections.name, "business")),
    db.select({ ok: runs.ok, error: runs.error, endedAt: runs.endedAt }).from(runs).where(and(eq(runs.job, "profile"), eq(runs.clientId, c.id))).orderBy(desc(runs.startedAt)).limit(1),
  ]);
  const profile = (p?.snapshot as ProfileSnapshot | null) ?? null;
  const details: Details | null = d ? {
    name: d.name, phone: d.phone ?? "", website: d.website ?? "", category: d.category ?? "", place: d.place ?? "", hours: d.hours ?? "",
    shortText: d.shortText ?? "", description: d.description ?? "", logo: "Current logo",
  } : null;
  const list: ListingRow[] = rows.map((r) => ({ id: r.id, site: r.site, url: r.url, status: r.status as ListingRow["status"], says: r.says as Says, sentOn: r.sentOn, readOn: r.readOn }));
  const markMap = new Map(marks.filter((m) => !isMonthly(m.stepId) || m.forMonth === month).map((m) => [m.stepId, { done: m.done, note: m.note }]));
  const googleConnected = !!c.gbpLocation && !!biz?.ok;
  const fixer = (check?.local as LocalFound | null) ?? null;
  const view = checklist({ today, googleConnected, profile: googleConnected ? profile : null, details, fixer, listings: list, marks: markMap });

  const activity: Activity[] = [];
  if (check?.local) activity.push({ face: "fixer", text: "Checked the website steps", at: check.checkedAt });
  if (lastProfile?.endedAt) activity.push({ face: "local", text: lastProfile.ok ? "Read the Google profile" : "Could not read the Google profile", at: lastProfile.endedAt });
  for (const m of marks) if (m.done && stepById(m.stepId)) activity.push({ face: null, text: `You ticked "${stepById(m.stepId)!.title}"`, at: m.updatedAt });
  for (const r of rows) {
    if (r.status === "sent" && r.sentOn) activity.push({ face: null, text: `You sent the ${r.site} listing`, at: new Date(`${r.sentOn}T12:00:00Z`) });
    else activity.push({ face: null, text: r.status === "live" ? `You updated the ${r.site} listing` : `You added ${r.site}`, at: r.updatedAt });
  }
  activity.sort((a, b) => b.at.getTime() - a.at.getTime());

  return {
    today, timeZone: s.timeZone, ...view, details, suggestedDetails: details ?? detailsFromProfile(googleConnected ? profile : null, c.name, c.website),
    listings: list, profile: googleConnected ? profile : null, googleConnected, hasProfile: !!c.gbpLocation, businessOk: !!biz?.ok,
    profileError: lastProfile && !lastProfile.ok ? lastProfile.error : null,
    month: googleConnected && p?.views && p.lastDay ? { views: p.views, calls: p.calls, siteClicks: p.siteClicks, lastDay: p.lastDay } : null,
    activity: activity.slice(0, 5),
  };
}


/** "This month" on the Dashboard: every client's monthly steps, and how many days are left to do them. */
export async function monthlyFor(list: Client[]) {
  const s = await getSettings();
  const today = wallClock(new Date(), s.timeZone).day;
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1; // today counts
  const rows = await Promise.all(list.map(async (c) => {
    const l = await localFor(c);
    const g = l.groups.find((x) => x.id === "month")!;
    return { id: c.id, name: c.name, logo: c.logoPath, steps: g.steps, done: g.done, of: g.steps.length };
  }));
  return { month: today.slice(0, 7), daysLeft, rows };
}
