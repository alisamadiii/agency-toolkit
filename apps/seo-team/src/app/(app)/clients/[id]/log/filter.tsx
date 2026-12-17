"use client";
import { usePathname, useRouter } from "next/navigation";
import { Segmented } from "@/components/controls";

export function LogFilter({ show }: { show: "all" | "ai" | "problems" }) {
  const router = useRouter(), path = usePathname();
  return (
    <div>
      <Segmented label="Show" value={show} onChange={(v) => router.push(v === "all" ? path : `${path}?show=${v}`)}
        options={[{ id: "all", label: "All" }, { id: "ai", label: "AI only" }, { id: "problems", label: "Problems" }]} />
    </div>
  );
}
