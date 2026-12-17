import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { clientDetails, clients, googleSites, profileState } from "@/db/schema";
import { detailsFromProfile } from "@/lib/local-seo";
import type { Business } from "./google/business";
import { setConnection } from "./discover";
import { log } from "./log";
import { claimRun, eachLimited, finishRun } from "./morning";

type Client = typeof clients.$inferSelect;

/** Keeps the list of Business Profiles the owner manages, for client Settings. */
export async function discoverProfiles(db: Db, biz: Business | null) {
  if (!biz) return setConnection(db, "business", false, "Run pnpm google:connect --business, then put GOOGLE_BUSINESS_REFRESH_TOKEN on the worker");
  const started = new Date();
  try {
    const list = await biz.locations();
    await db.transaction(async (tx) => {
      if (list.length)
        await tx.insert(googleSites).values(list.map((l) => ({ kind: "gbp", id: l.location, name: l.title, url: l.website, account: l.account, detail: l.address, seenAt: started })))
          .onConflictDoUpdate({ target: [googleSites.kind, googleSites.id], set: { name: sql`excluded.name`, url: sql`excluded.url`, account: sql`excluded.account`, detail: sql`excluded.detail`, seenAt: sql`excluded.seen_at` } });
      await tx.delete(googleSites).where(and(eq(googleSites.kind, "gbp"), lt(googleSites.seenAt, started)));
    });
    await setConnection(db, "business", list.length > 0, list.length ? `${list.length} Business ${list.length === 1 ? "Profile" : "Profiles"}, read only` : "The Google account manages no Business Profile");
  } catch (e) {
    await setConnection(db, "business", false, `Google said: ${(e as Error).message.slice(0, 160)}`);
  }
}

/** Reads one client's Business Profile. GET requests only (see google/business). */
export async function refreshProfile(db: Db, biz: Business, client: Client, today: string) {
  if (!client.gbpLocation || !client.gbpAccount) return;
  const { profile, performance } = await biz.snapshot(client.gbpAccount, client.gbpLocation, today);
  if (profile.title === null && profile.errors.length) throw new Error(profile.errors[0]);
  const pair = (x: [number, number] | undefined) => x ?? null;
  const row = {
    rating: profile.reviews?.rating ?? null, reviews: profile.reviews?.total ?? null, unanswered: profile.reviews?.waiting ?? null, photos: profile.photos,
    views: pair(performance?.views), calls: pair(performance?.calls), siteClicks: pair(performance?.siteClicks), lastDay: performance?.lastDay ?? null,
    snapshot: profile, checkedAt: new Date(),
  };
  await db.insert(profileState).values({ clientId: client.id, ...row }).onConflictDoUpdate({ target: profileState.clientId, set: row });
  // Business details start from what Google shows. Once they exist, only the owner changes them.
  const d = detailsFromProfile(profile, client.name, client.website);
  await db.insert(clientDetails).values({ clientId: client.id, name: d.name, phone: d.phone, website: d.website, category: d.category, place: d.place, hours: d.hours, shortText: d.shortText || null, description: d.description || null }).onConflictDoNothing();
  if (profile.errors.length) log("warn", `${client.name}: Business Profile partly read: ${profile.errors.join("; ")}`);
  return profile;
}

/** Every client with a Business Profile, 2 at a time, once per owner's day. One failure never stops the others. */
export async function refreshProfiles(db: Db, biz: Business | null, day: string, force = false) {
  if (!biz) return;
  await discoverProfiles(db, biz);
  const list = await db.select().from(clients).where(and(sql`${clients.archivedAt} is null`, isNotNull(clients.gbpLocation)));
  await eachLimited(list, 2, async (c) => {
    const id = await claimRun(db, "profile", c.id, day, force);
    if (id === null) return;
    try {
      const p = await refreshProfile(db, biz, c, day);
      // Read, but not all of it: still a good run, with what was missing kept as its note.
      await finishRun(db, id, true, p?.errors.length ? `Partly read. ${p.errors.join(" ")}` : undefined);
      log("info", `${c.name}: Business Profile read`);
    } catch (e) {
      await finishRun(db, id, false, (e as Error).message);
      log("error", `${c.name}: Business Profile failed: ${(e as Error).message}`);
    }
  });
}
