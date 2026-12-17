"use client";
import { useActionState } from "react";
import { saveAddress, type AddressState } from "@/app/actions/team";

/** No address yet: Atlas asks for it, with one field. */
export function AddressForm({ clientId, current }: { clientId: string; current: string | null }) {
  const [state, action, pending] = useActionState<AddressState, FormData>(saveAddress, { message: null });
  return (
    <form action={action} className="max-w-[640px] rounded-card bg-card p-5">
      <input type="hidden" name="clientId" value={clientId} />
      <label htmlFor="address" className="mb-1.5 block text-[0.9375rem] text-text-soft">Shop address</label>
      <div className="flex flex-wrap gap-2.5">
        <input id="address" name="address" defaultValue={current ?? ""} autoComplete="street-address" placeholder="1200 Main Street, Jacksonville, FL"
          className="min-h-[46px] min-w-0 flex-[1_1_260px] rounded-field border border-field-line bg-well px-3.5" />
        <button type="submit" disabled={pending} className="press min-h-[46px] rounded-[23px] bg-blue-button px-5 font-semibold text-white">Save</button>
      </div>
      {state.message && <p role="alert" className="mt-2 text-amber">{state.message}</p>}
    </form>
  );
}
