"use server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { logYou } from "@/lib/log-you";
import { clientDetails, clients, connections, listings, localSteps } from "@/db/schema";
import { getSettings } from "@/lib/data";
import { wallClock } from "@/lib/dates";
import { FIELDS, type Field, type Says } from "@/lib/listings";
import { handTick, isMonthly, monthOf, stepById } from "@/lib/local-seo";

/**
 * Local SEO saves. Every change updates the table, the counts, the ring and the next step together, because the
 * page is worked out again from these rows. Steps that check themselves can never be ticked here.
 */
const today = async () => wallClock(new Date(), (await getSettings()).timeZone).day;
// The Dashboard shows this month's tasks too.
const done = (clientId: string) => { revalidatePath(`/clients/${clientId}/local`); revalidatePath("/"); };
const clean = (v: FormDataEntryValue | null, max = 300) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

async function client(id: string) {
  const [c] = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, id));
  if (!c) throw new Error("This client is gone.");
  return c;
}

async function stepRow(clientId: string, stepId: string) {
  const forMonth = isMonthly(stepId) ? monthOf(await today()) : null;
  const [row] = await db.select().from(localSteps).where(and(eq(localSteps.clientId, clientId), eq(localSteps.stepId, stepId), forMonth ? eq(localSteps.forMonth, forMonth) : isNull(localSteps.forMonth)));
  return { row, forMonth };
}

export async function toggleStep(clientId: string, stepId: string) {
  const step = stepById(stepId);
  if (!step) return;
  const [c] = await db.select({ gbp: clients.gbpLocation }).from(clients).where(eq(clients.id, clientId));
  if (!c) throw new Error("This client is gone.");
  const [biz] = await db.select({ ok: connections.ok }).from(connections).where(eq(connections.name, "business"));
  if (!handTick(step, !!c.gbp && !!biz?.ok)) return; // Google, Fixer, Atlas or the table checks it: never by hand
  const { row, forMonth } = await stepRow(clientId, stepId);
  await db.insert(localSteps).values({ clientId, stepId, forMonth, done: !row?.done, note: row?.note ?? null })
    .onConflictDoUpdate({ target: [localSteps.clientId, localSteps.stepId, localSteps.forMonth], set: { done: !row?.done, updatedAt: new Date() } });
  await logYou(clientId, row?.done ? "unticked" : "ticked", step.title);
  done(clientId);
}

export async function saveNote(clientId: string, stepId: string, note: string) {
  if (!stepById(stepId)) return;
  await client(clientId);
  const text = note.trim().slice(0, 500) || null;
  const { row, forMonth } = await stepRow(clientId, stepId);
  await db.insert(localSteps).values({ clientId, stepId, forMonth, done: row?.done ?? false, note: text })
    .onConflictDoUpdate({ target: [localSteps.clientId, localSteps.stepId, localSteps.forMonth], set: { note: text, updatedAt: new Date() } });
  done(clientId);
}

export type DetailsState = { error: string | null; saved: boolean };

export async function saveDetails(_: DetailsState, form: FormData): Promise<DetailsState> {
  const clientId = String(form.get("clientId") ?? "");
  await client(clientId);
  const v = {
    name: clean(form.get("name"), 120), phone: clean(form.get("phone"), 40), website: clean(form.get("website"), 200), category: clean(form.get("category"), 120),
    place: clean(form.get("place")), hours: clean(form.get("hours")), shortText: clean(form.get("shortText"), 750) || null, description: clean(form.get("description"), 750) || null,
  };
  if (!v.name) return { error: "Give the business name.", saved: false };
  await db.insert(clientDetails).values({ clientId, ...v }).onConflictDoUpdate({ target: clientDetails.clientId, set: { ...v, updatedAt: new Date() } });
  done(clientId);
  return { error: null, saved: true };
}

export async function addListing(clientId: string, site: string) {
  await client(clientId);
  const name = site.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name || /^google$/i.test(name)) return; // Google is read from the profile itself
  await db.insert(listings).values({ clientId, site: name }).onConflictDoNothing();
  done(clientId);
}

async function listing(id: string) {
  const [l] = await db.select().from(listings).where(eq(listings.id, id));
  if (!l) throw new Error("This listing is gone.");
  return l;
}

export type ListingState = { error: string | null; saved: boolean };

/**
 * What someone read on the site, typed by hand: sites are never scraped. Per field: what it says, left empty,
 * not used on that site, or not read yet. A field nobody read is never counted as a match.
 */
export async function saveListing(_: ListingState, form: FormData): Promise<ListingState> {
  const l = await listing(String(form.get("id") ?? ""));
  const status = String(form.get("status") ?? "");
  if (!["todo", "sent", "live"].includes(status)) return { error: "Choose a status.", saved: false };
  const url = clean(form.get("url"), 500);
  if (url && !/^https?:\/\/[^\s]+$/i.test(url)) return { error: "The address must start with https://", saved: false };
  // The fields are only on the form for a live listing; otherwise what was read before stays.
  const says: Says = status === "live" ? {} : (l.says as Says);
  let read = status !== "live" && !!l.readOn;
  if (status === "live") for (const f of FIELDS) {
    const kind = String(form.get(`${f}-kind`) ?? "unread");
    if (kind === "says") { says[f] = clean(form.get(f), 750); read = true; }
    else if (kind === "empty") { says[f] = ""; read = true; }
    else if (kind === "not_used") { says[f] = null; read = true; }
  }
  const day = await today();
  await db.update(listings).set({
    status, url: url || null, says, readOn: status !== "live" ? l.readOn : read ? day : null, updatedAt: new Date(),
    sentOn: status === "sent" ? (l.sentOn ?? day) : l.sentOn,
  }).where(eq(listings.id, l.id));
  done(l.clientId);
  return { error: null, saved: true };
}

/** "Mark as fixed": the site now says what the business details say. */
export async function markFixed(id: string, field: Field) {
  if (!FIELDS.includes(field)) return;
  const l = await listing(id);
  const [d] = await db.select().from(clientDetails).where(eq(clientDetails.clientId, l.clientId));
  if (!d) return;
  const mine = { name: d.name, phone: d.phone, website: d.website, category: d.category, place: d.place, hours: d.hours, shortText: d.shortText, description: d.description, logo: "Current logo" }[field] ?? "";
  await db.update(listings).set({ says: sql`${listings.says} || ${JSON.stringify({ [field]: mine })}::jsonb`, readOn: await today(), updatedAt: new Date() }).where(eq(listings.id, l.id));
  done(l.clientId);
}

/** "Mark as sent": the details went to the site, which still has to approve them. */
export async function markSent(id: string) {
  const l = await listing(id);
  const day = await today();
  await db.update(listings).set({ status: "sent", sentOn: day, updatedAt: new Date() }).where(eq(listings.id, l.id));
  done(l.clientId);
}

export async function removeListing(id: string) {
  const l = await listing(id);
  await db.delete(listings).where(eq(listings.id, l.id));
  done(l.clientId);
}
