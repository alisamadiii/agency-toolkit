"use client";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

/** While a client is setting up, every page shows the setup view, except Settings, where a wrong property gets fixed. */
export function SetupOrPage({ setup, children }: { setup: ReactNode; children: ReactNode }) {
  return useSelectedLayoutSegment() === "settings" ? children : setup;
}
