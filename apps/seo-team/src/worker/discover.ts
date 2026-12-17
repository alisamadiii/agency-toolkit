import { and, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { connections, githubRepos, googleSites } from "@/db/schema";
import type { GitHub } from "./github";
import { domainOf } from "@/lib/sites";
import type { Google } from "./google/api";

/** Keeps the list of websites in the Google account, for Add a client. The web app never calls Google. */
export async function discoverSites(db: Db, google: Google) {
  const started = new Date();
  let sc: Awaited<ReturnType<Google["searchConsoleSites"]>>, ga: Awaited<ReturnType<Google["analyticsProperties"]>>;
  try {
    [sc, ga] = [await google.searchConsoleSites(), await google.analyticsProperties()];
  } catch (e) {
    await setConnection(db, "google", false, `Google said: ${(e as Error).message.slice(0, 160)}`);
    throw e;
  }
  await setConnection(db, "google", true, `${sc.length} Search Console and ${ga.length} Analytics websites`);
  const rows = [
    ...sc.map((s) => ({ kind: "gsc" as const, id: s.siteUrl, name: domainOf(s.siteUrl) ?? s.siteUrl, url: null, account: null })),
    // A property with several web streams appears once per address, matched by the first.
    ...ga.map((p) => ({ kind: "ga" as const, id: p.property, name: p.displayName, url: p.urls[0] ?? null, account: p.account })),
  ];
  await db.transaction(async (tx) => {
    if (rows.length)
      await tx.insert(googleSites).values(rows.map((r) => ({ ...r, seenAt: started })))
        .onConflictDoUpdate({ target: [googleSites.kind, googleSites.id], set: { name: sql`excluded.name`, url: sql`excluded.url`, account: sql`excluded.account`, seenAt: sql`excluded.seen_at` } });
    await tx.delete(googleSites).where(and(inArray(googleSites.kind, ["gsc", "ga"]), lt(googleSites.seenAt, started)));
  });
  return { searchConsole: sc.length, analytics: ga.length };
}

/** What Settings shows for an outside service. Plain words only, never a token. */
export async function setConnection(db: Db, name: string, ok: boolean, detail: string) {
  await db.insert(connections).values({ name, ok, detail, checkedAt: new Date() })
    .onConflictDoUpdate({ target: connections.name, set: { ok, detail, checkedAt: new Date() } });
}

/** Repos the read-only GitHub token can see, for linking a client to its website code. */
export async function discoverRepos(db: Db, gh: GitHub | null) {
  if (!gh) return setConnection(db, "github", false, "Set GITHUB_TOKEN on the worker (read only: Contents and Metadata)");
  const started = new Date();
  try {
    const repos = await gh.listRepos();
    await db.transaction(async (tx) => {
      if (repos.length)
        await tx.insert(githubRepos).values(repos.map((r) => ({ ...r, seenAt: started })))
          .onConflictDoUpdate({ target: githubRepos.fullName, set: { homepage: sql`excluded.homepage`, defaultBranch: sql`excluded.default_branch`, private: sql`excluded.private`, seenAt: sql`excluded.seen_at` } });
      await tx.delete(githubRepos).where(lt(githubRepos.seenAt, started));
    });
    const owner = process.env.GITHUB_OWNER?.trim();
    const hidden = repos.filter((r) => r.private).length;
    await setConnection(db, "github", repos.length > 0,
      repos.length === 0 && owner ? `The token sees no repos in ${owner}. Approve the token for the org, or give it repo access`
        : `${repos.length} repos${owner ? ` in ${owner}` : ""}, read only${hidden === 0 && !owner ? ". Only public ones: set GITHUB_OWNER to your org" : ""}`);
  } catch (e) {
    await setConnection(db, "github", false, `GitHub said: ${(e as Error).message.slice(0, 160)}`);
  }
}
