import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import {
  changeReviews, clientLogos, clients, commits, gaDaily, gaSources, gaTotals, githubRepos, googleSites, gscDaily, gscRows, jobs, profileState, sitemaps,
} from "@/db/schema";
import { domainOf } from "./sites";

/** gbp: a Business Profile location; left out, it stays as it is. */
export type ClientInput = { name: string; website: string; gsc: string | null; ga: string | null; repo: string | null; address: string | null; gbp?: string | null };
export type UpdateResult = { error: string | null; changed: string[]; reread: boolean };

/**
 * Changes a client. Only what really changed is touched:
 * - a new Search Console or Analytics property drops the old numbers (they belong to the other property),
 * - a new website drops the logo and the address check,
 * - a new repo drops the old commits and Claude's notes on them,
 * - a new Business Profile drops the old one's numbers and reads the new one,
 * and the worker reads everything new straight away. Every property must be one the worker saw in the account.
 */
export async function updateClientIn(db: Db, id: string, input: ClientInput): Promise<UpdateResult> {
  const fail = (error: string): UpdateResult => ({ error, changed: [], reread: false });
  const [c] = await db.select().from(clients).where(eq(clients.id, id));
  if (!c) return fail("This client is gone.");
  const name = input.name.trim().slice(0, 120);
  const website = domainOf(input.website);
  if (!name) return fail("Give the client a name.");
  if (!website) return fail("Type the website address, for example bunnysdonutshop.com.");
  if (!input.gsc && !input.ga) return fail("Choose at least one: Search Console or Analytics.");

  // Only a newly chosen property must be one the worker saw; an unchanged one may have left the list meanwhile.
  const newGsc = input.gsc !== c.gscProperty ? input.gsc : null, newGa = input.ga !== c.gaProperty ? input.ga : null;
  const ids = [newGsc, newGa].filter((x): x is string => !!x);
  const known = ids.length ? await db.select({ kind: googleSites.kind, id: googleSites.id }).from(googleSites).where(inArray(googleSites.id, ids)) : [];
  if (newGsc && !known.some((k) => k.kind === "gsc" && k.id === newGsc)) return fail("That Search Console property is not in your Google account.");
  if (newGa && !known.some((k) => k.kind === "ga" && k.id === newGa)) return fail("That Analytics property is not in your Google account.");
  const gbp = input.gbp === undefined ? c.gbpLocation : input.gbp;
  let gbpAccount = c.gbpAccount;
  if (gbp !== c.gbpLocation) {
    gbpAccount = null;
    if (gbp) {
      const [g] = await db.select().from(googleSites).where(and(eq(googleSites.kind, "gbp"), eq(googleSites.id, gbp)));
      if (!g?.account) return fail("That Business Profile is not in your Google account.");
      gbpAccount = g.account;
    }
  }
  if (input.repo && input.repo !== c.repo) {
    const [r] = await db.select().from(githubRepos).where(eq(githubRepos.fullName, input.repo));
    if (!r) return fail("That repo is not visible to the GitHub token.");
  }
  if (website !== c.website) {
    const [other] = await db.select({ id: clients.id }).from(clients).where(eq(clients.website, website));
    if (other) return fail("Another client already uses this website.");
  }
  const address = input.address?.trim().replace(/\s+/g, " ").slice(0, 200) || null;

  const changed: string[] = [];
  if (name !== c.name) changed.push("name");
  if (website !== c.website) changed.push("website");
  if (input.gsc !== c.gscProperty) changed.push("search console");
  if (input.ga !== c.gaProperty) changed.push("analytics");
  if (input.repo !== c.repo) changed.push("repo");
  if (address !== c.address) changed.push("address");
  if (gbp !== c.gbpLocation) changed.push("business profile");
  if (!changed.length) return { error: null, changed, reread: false };

  const reread = changed.some((x) => x === "website" || x === "search console" || x === "analytics");
  await db.transaction(async (tx) => {
    await tx.update(clients).set({
      name, website, gscProperty: input.gsc, gaProperty: input.ga, repo: input.repo, address, gbpLocation: gbp, gbpAccount,
      ...(changed.includes("website") ? { homeUrl: null, logoPath: null } : {}),
      ...(changed.includes("address") ? { placeId: null, lat: null, lng: null } : {}),
    }).where(eq(clients.id, id));
    if (changed.includes("search console")) await dropSearchConsole(tx as unknown as Db, id);
    if (changed.includes("analytics")) {
      await tx.delete(gaDaily).where(eq(gaDaily.clientId, id));
      await tx.delete(gaTotals).where(eq(gaTotals.clientId, id));
      await tx.delete(gaSources).where(eq(gaSources.clientId, id));
    }
    if (changed.includes("website")) await tx.delete(clientLogos).where(eq(clientLogos.clientId, id));
    if (changed.includes("repo")) {
      await tx.delete(commits).where(eq(commits.clientId, id));
      await tx.delete(changeReviews).where(eq(changeReviews.clientId, id));
      if (input.repo) await tx.insert(jobs).values({ kind: "sync_changes", payload: { clientId: id } });
    }
    if (changed.includes("business profile")) {
      await tx.delete(profileState).where(eq(profileState.clientId, id));
      if (gbp) await tx.insert(jobs).values({ kind: "profile", payload: { clientId: id } });
    }
    if (reread) await tx.insert(jobs).values({ kind: "first_report", payload: { clientId: id } });
  });
  return { error: null, changed, reread };
}

/** The numbers from a Search Console property the client no longer uses. */
export async function dropSearchConsole(db: Db, id: string) {
  await db.delete(gscDaily).where(eq(gscDaily.clientId, id));
  await db.delete(gscRows).where(eq(gscRows.clientId, id));
  await db.delete(sitemaps).where(eq(sitemaps.clientId, id));
}

/** Hides a client from the rail, the dashboard and the morning run. Its data stays. */
export async function archiveClientIn(db: Db, id: string) {
  await db.update(clients).set({ archivedAt: new Date() }).where(and(eq(clients.id, id)));
}
