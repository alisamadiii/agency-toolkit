"use client";
import { useActionState } from "react";
import { Mark } from "@/components/shell/Sidebar";
import { signIn, type SignInState } from "./actions";

/** A 380 wide card on the page: the coral mark, one line, a password field, a full-width primary button. */
export function SignInForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { error: null });
  return (
    <form action={action} className="card m-auto w-full max-w-[380px] px-6 pt-7 pb-6">
      <Mark size={36} />
      <h1 className="mt-4 text-lg font-semibold">Sign in to SEO Team</h1>
      <p className="mt-0.5 mb-5 text-[13px] text-text-muted">See how your clients are doing.</p>
      <label htmlFor="pw" className="mb-1 block text-xs font-medium text-text-soft">Password</label>
      <input id="pw" name="password" type="password" autoComplete="current-password" required autoFocus
        aria-invalid={state.error ? true : undefined} aria-describedby={state.error ? "pw-error" : undefined}
        className="field h-9 w-full px-3" />
      {state.error && <p id="pw-error" role="alert" className="mt-2 text-[13px] text-bad">{state.error}</p>}
      <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary mt-4 w-full !min-h-9">{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
