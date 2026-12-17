"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clients, googleSites, jobs } from "@/db/schema";
import { archiveClientIn, updateClientIn } from "@/lib/client-update";
import { betterProperty, domainOf } from "@/lib/sites";

/** Asks the worker to read the Google account again, unless it did in the last 10 minutes or is about to. */
export async function lookForSites() {
  await db.execute(sql`
    insert into jobs (kind, payload)
    select 'discover', '{}'::jsonb
    where not exists (select 1 from jobs where kind = 'discover' and (status in ('waiting','running') or created_at > now() - interval '10 minutes'))`);
}

export type AddState = { error: string | null };

/**
 * Adds a client. The owner picks the name, the website and any Search Console and Analytics property the worker
 * saw in the Google account, even when their names differ. Nothing typed by hand reaches Google.
 */
export async function addClient(_: AddState, form: FormData): Promise<AddState> {
  const domain = domainOf(String(form.get("website") ?? form.get("domain") ?? ""));
  const gsc = String(form.get("gsc") ?? "") || null;
  const ga = String(form.get("ga") ?? "") || null;
  if (!domain) return { error: "Type the website address, for example bunnysdonutshop.com." };
  if (!gsc && !ga) return { error: "Choose at least one so the team has something to read." };

  const [scRow] = gsc ? await db.select().from(googleSites).where(and(eq(googleSites.kind, "gsc"), eq(googleSites.id, gsc))) : [null];
  const [gaRow] = ga ? await db.select().from(googleSites).where(and(eq(googleSites.kind, "ga"), eq(googleSites.id, ga))) : [null];
  if ((gsc && !scRow) || (ga && !gaRow)) return { error: "That property is no longer in your Google account. Close this and try again." };

  const name = String(form.get("name") ?? "").trim().slice(0, 120) || domain;
  const [existing] = await db.select().from(clients).where(eq(clients.website, domain));
  let id: string;
  if (existing && !existing.archivedAt) return { error: "This website is already a client." };
  if (existing) {
    // Added again after it was removed: bring it back with the new choices.
    id = existing.id;
    const r = await updateClientIn(db, id, { name, website: domain, gsc, ga, repo: existing.repo, address: existing.address });
    if (r.error) return { error: r.error };
    await db.update(clients).set({ archivedAt: null }).where(eq(clients.id, id));
    if (!r.reread) await db.insert(jobs).values({ kind: "first_report", payload: { clientId: id } });
  } else {
    [{ id }] = await db.insert(clients).values({ name, website: domain, gscProperty: gsc, gaProperty: ga }).returning({ id: clients.id });
    await db.insert(jobs).values({ kind: "first_report", payload: { clientId: id } });
  }
  revalidatePath("/", "layout");
  redirect(`/clients/${id}/sunny`);
}

export type UpdateState = { error: string | null; saved: string | null };

/** Client settings: name, website, properties, repo and shop address. */
export async function updateClient(_: UpdateState, form: FormData): Promise<UpdateState> {
  const id = String(form.get("clientId") ?? "");
  const v = (k: string) => String(form.get(k) ?? "").trim();
  const r = await updateClientIn(db, id, { name: v("name"), website: v("website"), gsc: v("gsc") || null, ga: v("ga") || null, repo: v("repo") || null, address: v("address") || null, gbp: v("gbp") || null });
  if (r.error) return { error: r.error, saved: null };
  revalidatePath("/", "layout");
  if (!r.changed.length) return { error: null, saved: "Nothing changed." };
  return { error: null, saved: r.reread ? "✓ Saved. The team is reading the new numbers now." : "✓ Saved." };
}

/** Removes a client from every page and the morning run. Its data stays, and adding the website again brings it back. */
export async function removeClient(id: string) {
  await archiveClientIn(db, id);
  revalidatePath("/", "layout");
  redirect("/");
}

export type ConnectState = { message: string | null };

/** Connects a missing Search Console or Analytics property that the worker found for this client's domain. */
export async function connectProperty(_: ConnectState, form: FormData): Promise<ConnectState> {
  const clientId = String(form.get("clientId") ?? "");
  const kind = form.get("kind") === "ga" ? "ga" : "gsc";
  const [client] = await db.select().from(clients).where(eq(clients.id, clientId));
  if (!client) return { message: "This client is gone." };
  const sites = await db.select().from(googleSites).where(eq(googleSites.kind, kind));
  const match = sites
    .filter((s) => domainOf(kind === "gsc" ? s.id : s.url ?? "") === domainOf(client.website))
    .sort((a, b) => Number(b.id.startsWith("sc-domain:")) - Number(a.id.startsWith("sc-domain:")))[0];
  if (!match) {
    await lookForSites();
    return { message: `! ${client.website} is not in your Google ${kind === "gsc" ? "Search Console" : "Analytics"} yet. The team is looking again. Try Connect in a minute.` };
  }
  await db.update(clients).set(kind === "gsc" ? { gscProperty: match.id } : { gaProperty: match.id }).where(eq(clients.id, clientId));
  await db.insert(jobs).values({ kind: "first_report", payload: { clientId } });
  revalidatePath("/", "layout");
  return { message: "✓ Connected. The numbers arrive in a few minutes." };
}

/**
 * Moves a client to the right Search Console property after the site changed address.
 * The old numbers watched the wrong address, so they go, and the worker reads the new property from the start.
 */
export async function switchProperty(clientId: string): Promise<{ message: string | null }> {
  const [client] = await db.select().from(clients).where(eq(clients.id, clientId));
  if (!client) return { message: "This client is gone." };
  const ids = (await db.select({ id: googleSites.id }).from(googleSites).where(eq(googleSites.kind, "gsc"))).map((r) => r.id);
  const next = betterProperty(ids, domainOf(client.website) ?? "", client.homeUrl);
  if (!next || next === client.gscProperty) {
    await lookForSites();
    return { message: "! The new property is not in your Google account yet. Add it in Search Console, wait a minute, then press Switch again." };
  }
  const r = await updateClientIn(db, clientId, { name: client.name, website: client.website, gsc: next, ga: client.gaProperty, repo: client.repo, address: client.address });
  if (r.error) return { message: `! ${r.error}` };
  revalidatePath("/", "layout");
  return { message: null };
}
