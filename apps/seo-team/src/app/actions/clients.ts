"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clients, googleSites, gscDaily, gscRows, jobs } from "@/db/schema";
import { betterProperty, domainOf } from "@/lib/sites";

/** Asks the worker to read the Google account again, unless it did in the last 10 minutes or is about to. */
export async function lookForSites() {
  await db.execute(sql`
    insert into jobs (kind, payload)
    select 'discover', '{}'::jsonb
    where not exists (select 1 from jobs where kind = 'discover' and (status in ('waiting','running') or created_at > now() - interval '10 minutes'))`);
}

export type AddState = { error: string | null };

/** Adds a client from websites the worker saw in the Google account. Nothing typed by hand reaches Google. */
export async function addClient(_: AddState, form: FormData): Promise<AddState> {
  const domain = domainOf(String(form.get("domain") ?? ""));
  const gsc = String(form.get("gsc") ?? "") || null;
  const ga = String(form.get("ga") ?? "") || null;
  if (!domain) return { error: "Choose a website first." };
  if (!gsc && !ga) return { error: "Choose at least one so the team has something to read." };

  const [scRow] = gsc ? await db.select().from(googleSites).where(and(eq(googleSites.kind, "gsc"), eq(googleSites.id, gsc))) : [null];
  const [gaRow] = ga ? await db.select().from(googleSites).where(and(eq(googleSites.kind, "ga"), eq(googleSites.id, ga))) : [null];
  if ((gsc && !scRow) || (ga && !gaRow)) return { error: "That website is no longer in your Google account. Close this and try again." };
  if ((scRow && domainOf(scRow.id) !== domain) || (gaRow && domainOf(gaRow.url ?? "") !== domain)) return { error: "Those do not belong to the same website." };

  const name = String(form.get("name") ?? "").trim().slice(0, 120) || domain;
  let id: string;
  try {
    [{ id }] = await db.insert(clients).values({ name, website: domain, gscProperty: gsc, gaProperty: ga }).returning({ id: clients.id });
  } catch {
    return { error: "This website is already a client." };
  }
  await db.insert(jobs).values({ kind: "first_report", payload: { clientId: id } });
  revalidatePath("/", "layout");
  redirect(`/clients/${id}/sunny`);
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
  await db.transaction(async (tx) => {
    await tx.update(clients).set({ gscProperty: next }).where(eq(clients.id, clientId));
    await tx.delete(gscDaily).where(eq(gscDaily.clientId, clientId));
    await tx.delete(gscRows).where(eq(gscRows.clientId, clientId));
    await tx.insert(jobs).values({ kind: "first_report", payload: { clientId } });
  });
  revalidatePath("/", "layout");
  return { message: null };
}
