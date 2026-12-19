"use client";
import { useActionState } from "react";
import { saveAddress, type AddressState } from "@/app/actions/team";

/** No address yet: Atlas asks for it, with one field. */
export function AddressForm({ clientId, current }: { clientId: string; current: string | null }) {
  const [state, action, pending] = useActionState<AddressState, FormData>(saveAddress, { message: null });
  return (
    <form action={action} className="card max-w-[640px] p-4">
      <input type="hidden" name="clientId" value={clientId} />
      <label htmlFor="address" className="mb-1 block text-xs font-medium text-text-soft">Shop address</label>
      <div className="flex flex-wrap gap-2.5">
        <input id="address" name="address" defaultValue={current ?? ""} autoComplete="street-address" placeholder="1200 Main Street, Jacksonville, FL"
          className="field h-8 min-w-0 flex-[1_1_260px] px-2.5" />
        <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary">Save</button>
      </div>
      {state.message && <p role="alert" className="mt-2 text-[13px] text-warn">{state.message}</p>}
    </form>
  );
}
