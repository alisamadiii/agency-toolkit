"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { logYou } from "@/lib/log-you";
import { jobs, suggestions } from "@/db/schema";

/** Approve only asks for a draft. Nothing on the website changes until Publish in Drafts. */
export async function approveSuggestion(id: string) {
  const [s] = await db.update(suggestions).set({ status: "approved", answeredAt: new Date(), askAgainOn: null })
    .where(and(eq(suggestions.id, id), eq(suggestions.status, "open"))).returning({ id: suggestions.id, clientId: suggestions.clientId, title: suggestions.title });
  if (s) await db.insert(jobs).values({ kind: "write_draft", payload: { suggestionId: id } });
  if (s) await logYou(s.clientId, "approved", s.title);
  revalidatePath("/", "layout");
}

/** Not now: it comes back in 7 days. */
export async function skipSuggestion(id: string) {
  const [s] = await db.update(suggestions).set({ status: "skipped", answeredAt: new Date(), askAgainOn: sql`current_date + 7` })
    .where(and(eq(suggestions.id, id), eq(suggestions.status, "open"))).returning({ clientId: suggestions.clientId, title: suggestions.title });
  if (s) await logYou(s.clientId, "skipped", s.title);
  revalidatePath("/", "layout");
}

/** Undo either answer, as long as no draft has been written yet. */
export async function undoSuggestion(id: string) {
  await db.delete(jobs).where(and(eq(jobs.kind, "write_draft"), eq(jobs.status, "waiting"), sql`${jobs.payload}->>'suggestionId' = ${id}`));
  const [s] = await db.update(suggestions).set({ status: "open", answeredAt: null, askAgainOn: null })
    .where(and(eq(suggestions.id, id), sql`${suggestions.status} in ('approved','skipped')`, sql`not exists (select 1 from drafts d where d.suggestion_id = ${id})`))
    .returning({ clientId: suggestions.clientId, title: suggestions.title });
  if (s) await logYou(s.clientId, "undone", s.title);
  revalidatePath("/", "layout");
}
