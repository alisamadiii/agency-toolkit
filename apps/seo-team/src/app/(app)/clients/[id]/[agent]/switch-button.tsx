"use client";
import { useState, useTransition } from "react";
import { switchProperty } from "@/app/actions/clients";

export function SwitchButton({ clientId, label }: { clientId: string; label: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" disabled={pending} onClick={() => start(async () => setMessage((await switchProperty(clientId)).message))}
        className="press min-h-11 rounded-[22px] bg-blue-button px-5 font-semibold text-white">{pending ? "Looking…" : label}</button>
      {message && <p role="status" className="max-w-[320px] text-sm text-amber">{message}</p>}
    </div>
  );
}
