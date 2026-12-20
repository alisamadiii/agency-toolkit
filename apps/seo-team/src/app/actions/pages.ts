"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { clients, sitePages, suggestions } from "@/db/schema";
import { logYou } from "@/lib/log-you";
import { pageChecks } from "@/lib/pages";

/**
 * "Ask Penny to fix this page": adds one suggestion for the page's title, description and share tags. Penny writes it
 * when it is approved, like any other suggestion. Nothing on the website changes until Publish in Drafts.
 */
export async function askPennyForPage(clientId: string, path: string): Promise<{ message: string }> {
  const [[p], [c]] = await Promise.all([
    db.select().from(sitePages).where(and(eq(sitePages.clientId, clientId), eq(sitePages.path, path))).limit(1),
    db.select({ website: clients.website, homeUrl: clients.homeUrl }).from(clients).where(eq(clients.id, clientId)).limit(1),
  ]);
  if (!p || !c) return { message: "This page is no longer in the list." };
  const url = new URL(path, c.homeUrl ?? c.website).href;
  const r = pageChecks({ path, url, title: p.title, description: p.description, robots: p.robots, canonical: p.canonical,
    ogImage: p.ogWidth && p.ogHeight ? { width: p.ogWidth, height: p.ogHeight } : null });
  const todo = r.checks.filter((x) => x.tone !== "ok");
  if (!todo.length) return { message: "This page needs nothing." };
  const title = `Fix the tags on ${path}`;
  const [s] = await db.insert(suggestions).values({
    clientId, fingerprint: `pages:${path}`, foundBy: "fixer", writtenBy: "penny", priority: r.state === "hidden" ? "fix_now" : "quick_win",
    kind: "page_edit", title, why: todo.map((x) => `${x.label}: ${x.value}`).join(". ") + ".",
    beforeText: [p.title && `Title: ${p.title}`, p.description && `Description: ${p.description}`].filter(Boolean).join("\n") || null, pageUrl: url,
  }).onConflictDoNothing().returning({ id: suggestions.id });
  if (!s) return { message: "This page is already in Suggested improvements." };
  await logYou(clientId, "asked", title);
  revalidatePath("/", "layout");
  return { message: "Added to Suggested improvements. Approve it there and Penny writes the new tags." };
}
