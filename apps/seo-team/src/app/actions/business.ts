"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { adGroups, businessAnswers, clients, jobs, settings } from "@/db/schema";
import { cleanAnswers, cleanGroup, DRAFTS, type DraftKind } from "@/lib/business-info";

/** Business tab saves. Saving is automatic; nothing here calls Claude: a button only adds a job for the worker. */
async function client(id: string) {
  const [c] = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, id));
  if (!c) throw new Error("This client is gone.");
}
const done = (clientId: string) => revalidatePath(`/clients/${clientId}/business`);

/** Replaces the whole answers map, after the save rules. */
export async function saveAnswers(clientId: string, answers: Record<string, unknown>) {
  await client(clientId);
  const a = cleanAnswers(answers);
  const [r] = await db.insert(businessAnswers).values({ clientId, answers: a })
    .onConflictDoUpdate({ target: businessAnswers.clientId, set: { answers: a, updatedAt: new Date() } }).returning({ at: businessAnswers.updatedAt });
  return r!.at.toISOString();
}

export async function addGroup(clientId: string) {
  await client(clientId);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(adGroups).where(eq(adGroups.clientId, clientId));
  const [g] = await db.insert(adGroups).values({ clientId, name: "New group", keywords: [], position: n }).returning();
  done(clientId);
  return { id: g!.id, name: g!.name, niche: g!.niche, keywords: g!.keywords, adText: g!.adText };
}

/**
 * Saves a group's name, niche, keyword texts and ad lines. Monthly searches and click cost are never taken from the
 * page: they come from Atlas. A keyword keeps its numbers while its text stays the same.
 */
export async function saveGroup(clientId: string, id: string, patch: { name?: string; niche?: string; keywords?: { text: string }[]; adText?: unknown }) {
  const [g] = await db.select().from(adGroups).where(and(eq(adGroups.id, id), eq(adGroups.clientId, clientId)));
  if (!g) return;
  const known = new Map(g.keywords.map((k) => [k.text.toLowerCase(), k]));
  const clean = cleanGroup({ name: patch.name ?? g.name, niche: patch.niche ?? g.niche, keywords: (patch.keywords ?? g.keywords).map((k) => ({ text: k.text })), adText: patch.adText ?? g.adText });
  const keywords = clean.keywords.map((k) => ({ text: k.text, avgMonthlySearches: known.get(k.text.toLowerCase())?.avgMonthlySearches ?? null, maxCpc: known.get(k.text.toLowerCase())?.maxCpc ?? null }));
  await db.update(adGroups).set({ name: clean.name, niche: clean.niche, keywords, adText: clean.adText }).where(eq(adGroups.id, id));
}

export async function removeGroup(clientId: string, id: string) {
  await db.delete(adGroups).where(and(eq(adGroups.id, id), eq(adGroups.clientId, clientId)));
  done(clientId);
}

/** A Claude button: one job for the worker. The competitor check only while the owner allows web search. */
export async function askDraft(clientId: string, kind: DraftKind, groupId?: string) {
  await client(clientId);
  if (!(kind in DRAFTS)) return;
  if (kind === "verify") {
    const [s] = await db.select({ web: settings.businessWebCheck }).from(settings).limit(1);
    if (!s?.web) return;
  }
  const busy = await db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.kind, "business_draft"), sql`${jobs.status} in ('waiting','running')`,
    sql`${jobs.payload}->>'clientId' = ${clientId}`, sql`${jobs.payload}->>'kind' = ${kind}`, sql`coalesce(${jobs.payload}->>'groupId','') = ${groupId ?? ""}`)).limit(1);
  if (!busy.length) await db.insert(jobs).values({ kind: "business_draft", payload: { clientId, kind, ...(groupId ? { groupId } : {}) } });
  done(clientId);
}
