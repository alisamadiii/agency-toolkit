import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { logEntries } from "@/db/schema";
import type { LogDetails } from "./log-rows";

export type LogItem = {
  id: number; at: Date; kind: "ok" | "warn" | "note" | "you"; agent: string | null; title: string; sub: string | null;
  details: LogDetails; hasRaw: boolean;
};

/** The client's Log tab rows, newest first. `raw` stays in the database: only "Copy raw data" asks for it. */
export async function logFor(clientId: string, days = 90): Promise<LogItem[]> {
  const rows = await db.select({
    id: logEntries.id, at: logEntries.at, kind: logEntries.kind, agent: logEntries.agent, title: logEntries.title, sub: logEntries.sub,
    details: logEntries.details, hasRaw: sql<boolean>`${logEntries.raw} is not null`,
  }).from(logEntries)
    .where(and(eq(logEntries.clientId, clientId), gte(logEntries.at, sql`now() - ${`${days} days`}::interval`)))
    .orderBy(desc(logEntries.at), desc(logEntries.id)).limit(600);
  return rows as LogItem[];
}

/** For "Copy raw data" only. */
export async function rawOf(id: number, clientId: string): Promise<string | null> {
  const [r] = await db.select({ raw: logEntries.raw }).from(logEntries).where(and(eq(logEntries.id, id), eq(logEntries.clientId, clientId)));
  return r?.raw == null ? null : JSON.stringify(r.raw, null, 2);
}
