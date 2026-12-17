"use client";
import { useActionState } from "react";
import { connectProperty, type ConnectState } from "@/app/actions/clients";

/** One line on what is missing, and a Connect button that looks for it in the Google account. */
export function ConnectMissing({ clientId, what }: { clientId: string; what: "Search Console" | "Analytics" }) {
  const [state, action, pending] = useActionState<ConnectState, FormData>(connectProperty, { message: null });
  return (
    <form action={action} className="flex flex-wrap items-center gap-4 rounded-card bg-card p-5">
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="kind" value={what === "Search Console" ? "gsc" : "ga"} />
      <p className="min-w-0 flex-[1_1_260px] text-text-soft">
        {state.message ?? `Add this website to Google ${what}, then press Connect.`}
      </p>
      <button type="submit" disabled={pending} className="press min-h-11 rounded-[22px] bg-blue-button px-5 font-semibold text-white">Connect</button>
    </form>
  );
}
