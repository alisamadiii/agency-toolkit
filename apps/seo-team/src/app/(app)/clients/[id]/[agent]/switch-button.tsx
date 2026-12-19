"use client";
import { useState } from "react";
import { useAction } from "@/components/page/Toast";
import { switchProperty } from "@/app/actions/clients";

export function SwitchButton({ clientId, label }: { clientId: string; label: string }) {
  const [pending, start] = useAction();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" disabled={pending} aria-busy={pending} onClick={() => start(async () => setMessage((await switchProperty(clientId)).message))}
        className="btn btn-primary">{pending ? "Looking…" : label}</button>
      {message && <p role="status" className="max-w-[320px] text-[13px] text-warn">{message}</p>}
    </div>
  );
}
