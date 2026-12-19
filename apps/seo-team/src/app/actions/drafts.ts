"use server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { logYou } from "@/lib/log-you";
import { clients, drafts, jobs, suggestions } from "@/db/schema";

const done = () => revalidatePath("/", "layout");

/** Publish is the only thing that changes a client site, and only through a pull request the worker opens. */
export async function publishDraft(id: string) {
  const [d] = await db.select({ status: drafts.status, repo: clients.repo, clientId: drafts.clientId, title: drafts.title }).from(drafts).innerJoin(clients, eq(clients.id, drafts.clientId)).where(eq(drafts.id, id));
  if (!d?.repo || !["ready", "failed"].includes(d.status)) return;
  await db.update(drafts).set({ status: "publishing", error: null }).where(eq(drafts.id, id));
  await db.insert(jobs).values({ kind: "publish", payload: { draftId: id } });
  await logYou(d.clientId, "published", d.title);
  done();
}

/** No repo: the owner copied the change and made it by hand. */
export async function markDone(id: string) {
  const [d] = await db.update(drafts).set({ status: "published", publishedAt: new Date() }).where(and(eq(drafts.id, id), eq(drafts.status, "ready"))).returning();
  if (d?.suggestionId) await db.update(suggestions).set({ status: "done" }).where(eq(suggestions.id, d.suggestionId));
  if (d) await logYou(d.clientId, "published", d.title);
  done();
}

/** Undo "Mark as done". A change published by pull request is undone by another pull request (milestone 4). */
export async function undoDone(id: string) {
  const [d] = await db.update(drafts).set({ status: "ready", publishedAt: null })
    .where(and(eq(drafts.id, id), eq(drafts.status, "published"), isNull(drafts.pullRequestUrl))).returning();
  if (d?.suggestionId) await db.update(suggestions).set({ status: "approved" }).where(eq(suggestions.id, d.suggestionId));
  done();
}

export async function discardDraft(id: string) {
  const [d] = await db.update(drafts).set({ status: "discarded" }).where(and(eq(drafts.id, id), sql`${drafts.status} in ('ready','failed')`)).returning();
  if (d) await logYou(d.clientId, "discarded", d.title);
  done();
}

export async function undoDiscard(id: string) {
  await db.update(drafts).set({ status: "ready" }).where(and(eq(drafts.id, id), eq(drafts.status, "discarded")));
  done();
}

export async function askForChange(id: string, text: string) {
  const request = text.trim().slice(0, 1000);
  if (!request) return;
  const [d] = await db.update(drafts).set({ status: "changing", changeRequest: request }).where(and(eq(drafts.id, id), eq(drafts.status, "ready"))).returning({ id: drafts.id });
  if (d) await db.insert(jobs).values({ kind: "change_draft", payload: { draftId: id } });
  done();
}
