"use server";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { blogIdeas, clients, jobs } from "@/db/schema";

/** Write a draft: Penny writes it (milestone 4). The idea reads "Penny is writing a draft" until then. */
export async function writeBlog(id: string) {
  const [b] = await db.update(blogIdeas).set({ status: "writing" }).where(and(eq(blogIdeas.id, id), eq(blogIdeas.status, "open"))).returning({ id: blogIdeas.id });
  if (b) await db.insert(jobs).values({ kind: "write_draft", payload: { blogIdeaId: id } });
  revalidatePath("/", "layout");
}

export async function undoBlog(id: string) {
  await db.delete(jobs).where(and(eq(jobs.kind, "write_draft"), eq(jobs.status, "waiting"), sql`${jobs.payload}->>'blogIdeaId' = ${id}`));
  await db.update(blogIdeas).set({ status: "open" }).where(and(eq(blogIdeas.id, id), eq(blogIdeas.status, "writing"), sql`not exists (select 1 from drafts d where d.blog_idea_id = ${id})`));
  revalidatePath("/", "layout");
}

/** Another idea: this one moves to the back of this week's list. */
export async function anotherIdea(id: string) {
  await db.execute(sql`
    update blog_ideas b set place = (select max(place) + 1 from blog_ideas x where x.client_id = b.client_id and x.week_of = b.week_of)
    where b.id = ${id} and b.status = 'open'`);
  revalidatePath("/", "layout");
}

export type AddressState = { message: string | null };

/** Atlas needs the shop's address. The worker looks the place up once, and the owner confirms the match. */
export async function saveAddress(_: AddressState, form: FormData): Promise<AddressState> {
  const id = String(form.get("clientId") ?? "");
  const address = String(form.get("address") ?? "").trim().replace(/\s+/g, " ").slice(0, 200);
  if (address.length < 8) return { message: "! Type the full street address, with the town." };
  await db.update(clients).set({ address, placeId: null, lat: null, lng: null }).where(eq(clients.id, id));
  revalidatePath("/", "layout");
  return { message: null };
}
