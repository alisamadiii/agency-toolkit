"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** While the worker is busy, read the page again every few seconds, so nobody has to press reload. */
export function AutoRefresh({ every = 3000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
