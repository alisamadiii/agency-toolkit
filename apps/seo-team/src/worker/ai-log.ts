import { eq, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { aiCalls } from "@/db/schema";
import { askClaude } from "@/lib/ask-claude";
import { describeAiCall } from "@/lib/log-rows";
import { writeLog } from "./log-entry";

export const MAX_INPUT = 100_000; // characters of input kept in the log
const KEEP_DAYS = 90;

type AskArgs = Parameters<typeof askClaude>[0];
export type Outcome = "saved" | "dropped" | "failed" | "usage_limit";
type Where = { clientId: string | null; task: string; subject?: string | null };

/** The input as stored: whole when it is small, otherwise its first part and how big it was. */
export function keepInput(data: unknown): unknown {
  const text = JSON.stringify(data) ?? "null";
  return text.length <= MAX_INPUT ? data : { cut: true, size: text.length, start: text.slice(0, MAX_INPUT) };
}

/**
 * Every Claude call goes through here, so each one leaves a row in ai_calls: the input, the answer and how long it
 * took. A failed call is stored as failed (or usage_limit) and thrown again. A good answer is stored as pending
 * until the caller says what it did with it, with markOutcome.
 */
export async function askLogged<T>(db: Db, where: Where, args: AskArgs, ask: typeof askClaude = askClaude): Promise<{ answer: T; id: number }> {
  const started = new Date();
  const row = { clientId: where.clientId, task: where.task, subject: where.subject ?? null, startedAt: started, input: keepInput(args.data) };
  try {
    const answer = await ask<T>(args);
    const [r] = await db.insert(aiCalls).values({ ...row, ms: Date.now() - started.getTime(), outcome: "pending", output: answer as object }).returning({ id: aiCalls.id });
    return { answer, id: r!.id };
  } catch (e) {
    const m = (e as Error).message;
    const failed = { ...row, ms: Date.now() - started.getTime(), outcome: /usage limit|rate limit|quota/i.test(m) ? "usage_limit" : "failed", reason: m.slice(0, 500), output: null };
    await db.insert(aiCalls).values(failed);
    await writeLog(db, where.clientId, describeAiCall(failed));
    throw e;
  }
}

/** What the app did with an answer: saved it, or dropped it and why. */
export async function markOutcome(db: Db, id: number, outcome: Outcome, reason: string | null = null) {
  const [a] = await db.update(aiCalls).set({ outcome, reason: reason?.slice(0, 500) ?? null }).where(eq(aiCalls.id, id)).returning();
  if (a) await writeLog(db, a.clientId, describeAiCall(a));
}

/** The log keeps 90 days. */
export async function trimAiLog(db: Db) {
  await db.delete(aiCalls).where(lt(aiCalls.startedAt, sql`now() - ${`${KEEP_DAYS} days`}::interval`));
}
