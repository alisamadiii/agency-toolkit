"use server";
import { hash, verify } from "@node-rs/argon2";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { jobs, settings } from "@/db/schema";

type Field = { reportTime: string } | { toDiscord: boolean } | { toEmail: boolean } | { localWeekday: number } | { weeklyBlogs: boolean };

/** Settings save by themselves, one field at a time. Anything unexpected is ignored. */
export async function saveSetting(change: Field) {
  const [[key, value]] = Object.entries(change) as [string, unknown][];
  const ok =
    (key === "reportTime" && typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)) ||
    (key === "localWeekday" && Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 7) ||
    (["toDiscord", "toEmail", "weeklyBlogs"].includes(key) && typeof value === "boolean");
  if (!ok) return;
  await db.update(settings).set({ [key]: value }).where(eq(settings.onlyRow, true));
  revalidatePath("/", "layout");
}

export type PasswordState = { message: string | null; ok?: boolean };

export async function changePassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const current = String(form.get("current") ?? ""), next = String(form.get("next") ?? ""), again = String(form.get("again") ?? "");
  const [s] = await db.select({ hash: settings.passwordHash }).from(settings).where(eq(settings.onlyRow, true));
  if (!s || !(await verify(s.hash, current).catch(() => false))) return { message: "! The current password is not right." };
  if (next.length < 12) return { message: "! Use at least 12 characters." };
  if (next !== again) return { message: "! The two new passwords are different." };
  await db.update(settings).set({ passwordHash: await hash(next, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 }) }).where(eq(settings.onlyRow, true));
  return { message: "✓ Password changed.", ok: true };
}

/** "Run now": the worker does the whole daily check at once. A second press while it runs adds nothing. */
export async function runNow() {
  const [busy] = await db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.kind, "run_now"), sql`${jobs.status} in ('waiting','running')`)).limit(1);
  if (!busy) await db.insert(jobs).values({ kind: "run_now", payload: {} });
  revalidatePath("/settings");
}
