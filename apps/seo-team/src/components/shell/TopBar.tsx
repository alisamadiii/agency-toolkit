"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Segmented } from "@/components/controls";
import type { RangeId } from "@/lib/periods";

const OPTIONS: { id: RangeId; label: string }[] = [{ id: "7d", label: "7 days" }, { id: "28d", label: "28 days" }, { id: "3m", label: "3 months" }];

/** Sticky, blurred. Left: date or context. Right: the range control. */
export function TopBar({ title, range }: { title: string; range?: RangeId }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const pick = (id: RangeId) => {
    const next = new URLSearchParams(params);
    if (id === "7d") next.delete("range"); else next.set("range", id);
    router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  return (
    <div className="topbar sticky top-0 z-[2] flex min-h-[68px] flex-wrap items-center justify-between gap-2.5 px-9 py-3 max-[760px]:px-4">
      <span className="font-semibold">{title}</span>
      {range && <Segmented label="Time range" value={range} options={OPTIONS} onChange={pick} />}
    </div>
  );
}
