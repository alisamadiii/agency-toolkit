import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { clients, sitemaps } from "@/db/schema";
import type { Google } from "./google/api";

type Client = typeof clients.$inferSelect;

/** Copies what Search Console says about the client's sitemaps. Read only. */
export async function refreshSitemaps(db: Db, google: Google, client: Client) {
  if (!client.gscProperty) return [];
  const list = await google.listSitemaps(client.gscProperty);
  await db.transaction(async (tx) => {
    await tx.delete(sitemaps).where(eq(sitemaps.clientId, client.id));
    if (list.length)
      await tx.insert(sitemaps).values(list.map((m) => ({
        clientId: client.id, path: m.path, pending: m.pending, errors: m.errors, warnings: m.warnings, pages: m.pages,
        lastSubmitted: m.lastSubmitted ? new Date(m.lastSubmitted) : null, lastDownloaded: m.lastDownloaded ? new Date(m.lastDownloaded) : null,
      })));
  });
  return list;
}

/**
 * The sitemap to (re)submit: the ones Google already knows, else /sitemap.xml on the address the site really uses.
 * For a one-address property it must sit under that address, or Google refuses it.
 */
export function sitemapFeeds(client: Client, known: string[]): string[] {
  if (known.length) return known;
  const base = client.gscProperty?.startsWith("sc-domain:") ? client.homeUrl ?? `https://${client.website}/` : client.gscProperty ?? `https://${client.website}/`;
  return [new URL("/sitemap.xml", base).href];
}

/** Submits every sitemap of the client, then reads their state back. */
export async function submitSitemaps(db: Db, google: Google, client: Client) {
  if (!client.gscProperty) throw new Error("No Search Console property for this client");
  const known = (await google.listSitemaps(client.gscProperty)).map((m) => m.path);
  const feeds = sitemapFeeds(client, known);
  for (const feed of feeds) await google.submitSitemap(client.gscProperty, feed);
  await refreshSitemaps(db, google, client);
  return feeds;
}
