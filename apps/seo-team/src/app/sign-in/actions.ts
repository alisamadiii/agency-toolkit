"use server";
import { verify } from "@node-rs/argon2";
import { desc, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { settings, signInAttempts } from "@/db/schema";
import { makeSession, SESSION_COOKIE } from "@/lib/session";
import { LOCK_MS, lockedUntil, WINDOW_MS } from "@/lib/sign-in-lock";

export type SignInState = { error: string | null };

export async function signIn(_: SignInState, form: FormData): Promise<SignInState> {
  const password = String(form.get("password") ?? "");
  const now = new Date();
  const since = new Date(now.getTime() - WINDOW_MS - LOCK_MS);
  const recent = await db.select().from(signInAttempts).where(gt(signInAttempts.at, since)).orderBy(desc(signInAttempts.at));
  const lastOk = recent.findIndex((a) => a.ok);
  const fails = (lastOk === -1 ? recent : recent.slice(0, lastOk)).map((a) => a.at);
  const until = lockedUntil(fails, now);
  if (until) {
    const mins = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
    return { error: `Too many wrong tries. Sign-in opens again in ${mins} minute${mins > 1 ? "s" : ""}.` };
  }

  const [s] = await db.select({ hash: settings.passwordHash }).from(settings).where(eq(settings.onlyRow, true));
  if (!s) return { error: "No password is set yet. Run pnpm set-password on the server." };
  const ok = password.length > 0 && (await verify(s.hash, password).catch(() => false));
  await db.insert(signInAttempts).values({ ok });
  await db.delete(signInAttempts).where(lt(signInAttempts.at, new Date(now.getTime() - 30 * 86_400_000)));
  if (!ok) return { error: "That password is not right. Try again." };

  const session = await makeSession(process.env.SESSION_SECRET ?? "");
  (await cookies()).set(SESSION_COOKIE, session.value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: session.expires,
  });
  redirect("/");
}

export async function signOut() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/sign-in");
}
