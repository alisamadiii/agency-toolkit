"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { rawData } from "@/app/actions/log";
import { Segmented } from "@/components/controls";
import type { Filter } from "@/lib/log-view";

export function LogFilter({ show, notes, problems }: { show: Filter; notes: number; problems: number }) {
  const router = useRouter(), path = usePathname();
  return (
    <Segmented label="Show" value={show} onChange={(v) => router.push(v === "all" ? path : `${path}?show=${v}`, { scroll: false })}
      options={[{ id: "all", label: "All" }, { id: "notes", label: `Team notes ${notes}` }, { id: "problems", label: `Problems ${problems}` }]} />
  );
}

/** Copies the row's JSON for support. It is never shown. */
export function CopyRaw({ id, clientId }: { id: number; clientId: string }) {
  const [said, setSaid] = useState<string | null>(null);
  const copy = async () => {
    const text = await rawData(id, clientId);
    if (!text) return setSaid("Nothing to copy");
    try { await navigator.clipboard.writeText(text); setSaid("✓ Copied"); } catch { setSaid("Copy is blocked"); }
    setTimeout(() => setSaid(null), 2000);
  };
  return (
    <button type="button" onClick={copy} className="btn btn-quiet -ml-1.5 !min-h-7 !px-1.5 text-xs">
      {said ?? "Copy raw data"}
    </button>
  );
}
