import "server-only";
import { db } from "@/db";
import { logEntries } from "@/db/schema";
import { describeYou } from "./log-rows";

/** A "you" row on the client's Log tab. Best effort: it never stops what the owner did. */
export async function logYou(clientId: string | null | undefined, what: Parameters<typeof describeYou>[0], name: string) {
  if (!clientId) return;
  const r = describeYou(what, name);
  await db.insert(logEntries).values({ clientId, kind: r.kind, title: r.title, details: r.details }).catch(() => {});
}
