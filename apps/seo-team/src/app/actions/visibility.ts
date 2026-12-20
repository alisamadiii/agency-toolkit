"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { aiQuestions, backlinkChecks, clients, jobs, suggestions } from "@/db/schema";
import { readyList } from "@/lib/ai-answers";
import type { DeadTarget } from "@/lib/backlinks";
import { aiFor } from "@/lib/visibility-data";

type Kind = "ai_questions" | "ai_check" | "backlinks";
const MAX_APPROVED = 20; // the worker checks at most 20; each costs two paid answers a week

async function approvedCount(clientId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(aiQuestions).where(and(eq(aiQuestions.clientId, clientId), eq(aiQuestions.approved, true)));
  return r?.n ?? 0;
}
const done = () => revalidatePath("/", "layout");

async function client(id: string) {
  const [c] = await db.select({ id: clients.id }).from(clients).where(eq(clients.id, id));
  if (!c) throw new Error("No such client");
  return c;
}

/** One of the owner's buttons: a job for the worker, unless the same one is already waiting or running. */
export async function startJob(clientId: string, kind: Kind) {
  await client(clientId);
  const busy = await db.select({ id: jobs.id }).from(jobs)
    .where(and(eq(jobs.kind, kind), sql`${jobs.status} in ('waiting','running')`, sql`${jobs.payload}->>'clientId' = ${clientId}`)).limit(1);
  if (!busy.length) await db.insert(jobs).values({ kind, payload: { clientId } });
  done();
}

/** A question the owner writes is approved at once. */
export async function addQuestion(clientId: string, text: string): Promise<{ message: string | null }> {
  await client(clientId);
  const question = text.trim().replace(/\s+/g, " ");
  if (question.length < 5 || question.length > 200) return { message: "Write a question of 5 to 200 characters." };
  if ((await approvedCount(clientId)) >= MAX_APPROVED) return { message: `${MAX_APPROVED} questions are already switched on. Switch one off first.` };
  const r = await db.insert(aiQuestions).values({ clientId, question, approved: true }).onConflictDoNothing().returning({ id: aiQuestions.id });
  done();
  return { message: r.length ? null : "That question is already on the list." };
}

export async function setApproved(id: number, approved: boolean): Promise<{ message: string | null }> {
  const [q] = await db.select({ clientId: aiQuestions.clientId }).from(aiQuestions).where(eq(aiQuestions.id, id));
  if (!q) return { message: "That question is gone." };
  if (approved && (await approvedCount(q.clientId)) >= MAX_APPROVED) return { message: `${MAX_APPROVED} questions are already switched on. Switch one off first.` };
  await db.update(aiQuestions).set({ approved }).where(eq(aiQuestions.id, id));
  done();
  return { message: null };
}

export async function removeQuestion(id: number) {
  await db.delete(aiQuestions).where(eq(aiQuestions.id, id));
  done();
}

/**
 * "Ask Fixer" / "Ask Penny" on AI answers and Backlinks: adds one suggestion the owner approves like any other.
 * The words come from our own checks, never from the page.
 */
export async function askTeam(clientId: string, item: { kind: "ready"; id: string } | { kind: "dead"; path: string }): Promise<{ message: string }> {
  await client(clientId);
  let s: { fingerprint: string; writtenBy: "fixer" | "penny"; kind: "site_fix" | "page_edit"; title: string; why: string; pageUrl?: string | null } | null = null;
  if (item.kind === "ready") {
    const { ready } = await aiFor(clientId);
    const r = ready ? readyList(ready).find((x) => x.id === item.id && !x.done && x.ask) : null;
    if (r) s = { fingerprint: `ai-ready:${r.id}`, writtenBy: r.ask === "Penny" ? "penny" : "fixer", kind: r.ask === "Penny" ? "page_edit" : "site_fix", title: r.title, why: r.line };
  } else {
    const [b] = await db.select({ dead: backlinkChecks.deadTargets }).from(backlinkChecks).where(eq(backlinkChecks.clientId, clientId)).orderBy(sql`${backlinkChecks.checkedOn} desc`).limit(1);
    const d = ((b?.dead ?? []) as DeadTarget[]).find((x) => x.path === item.path);
    if (d) s = { fingerprint: `dead-link:${d.path}`, writtenBy: "fixer", kind: "site_fix", title: d.to ? `Redirect ${d.path} to ${d.to}` : `Redirect ${d.path} to a live page`,
      why: `${d.sites === 1 ? "1 site links" : `${d.sites} sites link`} to ${d.path}, which no longer exists. A redirect keeps those links counting.`, pageUrl: d.path };
  }
  if (!s) return { message: "Nothing to fix here anymore." };
  const [row] = await db.insert(suggestions).values({ clientId, foundBy: "atlas", priority: "quick_win", ...s }).onConflictDoNothing().returning({ id: suggestions.id });
  done();
  return { message: row ? "Added to Suggested improvements. Approve it there." : "This is already in Suggested improvements." };
}
