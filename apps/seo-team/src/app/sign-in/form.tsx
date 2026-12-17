"use client";
import { useActionState } from "react";
import { Emoji } from "@/components/controls";
import { signIn, type SignInState } from "./actions";

export function SignInForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { error: null });
  return (
    <form action={action} className="m-auto w-full max-w-[400px] text-center">
      <div aria-hidden className="flex justify-center gap-2.5">
        {(["scout", "pulse", "atlas", "penny", "fixer"] as const).map((n) => <Emoji key={n} name={n} size={54} />)}
      </div>
      <h1 className="mt-[26px] mb-1.5 text-4xl leading-[1.1] font-bold tracking-[-0.022em]">Your SEO team</h1>
      <p className="mb-[26px] text-[1.0625rem] text-text-muted">Sign in to see how your clients are doing.</p>
      <label htmlFor="pw" className="mb-1.5 block text-left text-[0.9375rem] text-text-soft">Password</label>
      <input id="pw" name="password" type="password" autoComplete="current-password" required autoFocus
        aria-invalid={state.error ? true : undefined} aria-describedby={state.error ? "pw-error" : undefined}
        className="h-[50px] w-full rounded-tile border border-field-line bg-card px-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue" />
      {state.error && <p id="pw-error" role="alert" className="mt-2 text-left text-[0.9375rem] text-red">{state.error}</p>}
      <button type="submit" disabled={pending} className="press mt-3.5 h-[50px] w-full rounded-[25px] bg-blue-button font-semibold text-white disabled:opacity-70">
        Sign in
      </button>
    </form>
  );
}
