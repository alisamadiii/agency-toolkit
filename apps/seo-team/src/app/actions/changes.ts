"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { changeReviews, clients, commits, githubRepos, jobs } from "@/db/schema";

/** Links a client to a repo the worker's token can see, then asks the worker to read its commits. */
export async function linkRepo(clientId: string, fullName: string): Promise<{ message: string | null }> {
  const [repo] = await db.select().from(githubRepos).where(eq(githubRepos.fullName, fullName));
  if (!repo) return { message: "! That repo is not visible to the GitHub token any more." };
  await db.update(clients).set({ repo: repo.fullName }).where(eq(clients.id, clientId));
  await db.insert(jobs).values({ kind: "sync_changes", payload: { clientId } });
  revalidatePath("/", "layout");
  return { message: null };
}

/** Unlinks the repo and forgets its commits and Claude's notes on them. */
export async function unlinkRepo(clientId: string) {
  await db.transaction(async (tx) => {
    await tx.update(clients).set({ repo: null }).where(eq(clients.id, clientId));
    await tx.delete(commits).where(eq(commits.clientId, clientId));
    await tx.delete(changeReviews).where(eq(changeReviews.clientId, clientId));
    await tx.delete(jobs).where(and(eq(jobs.kind, "sync_changes"), eq(jobs.status, "waiting"), sql`${jobs.payload}->>'clientId' = ${clientId}`));
  });
  revalidatePath("/", "layout");
}
