"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Emoji } from "@/components/controls";
import { keepInView } from "./Rail";

const TEAM = [
  ["sunny", "Sunny", "Overview"],
  ["scout", "Scout", "Google searches"],
  ["pulse", "Pulse", "Website visitors"],
  ["atlas", "Atlas", "Local rankings"],
  ["penny", "Penny", "Titles and pages"],
  ["fixer", "Fixer", "Website problems"],
] as const;

/** The 248 wide team bar. Only shows when a client is open. */
export function Sidebar({ id, name, status, statusClass, footer, footerWarn }: { id: string; name: string; status: string; statusClass: string; footer: string[]; footerWarn?: string }) {
  const path = usePathname();
  const nav = useRef<HTMLDivElement>(null);
  // On a phone the bar scrolls sideways: keep the open item in view.
  useEffect(() => { keepInView(nav.current); }, [path]);
  const range = useSearchParams().get("range");
  const agent = path.split("/")[3] ?? "sunny";
  return (
    <div className="flex-[0_0_248px] bg-sidebar max-[760px]:max-w-full max-[760px]:min-w-0 max-[760px]:flex-[1_1_100%]">
    <nav aria-label={`${name}: the team`} className="flex flex-col gap-3.5 px-3 pt-6 pb-5 max-[760px]:gap-2.5 max-[760px]:px-4 max-[760px]:py-3.5 min-[761px]:sticky min-[761px]:top-0 min-[761px]:h-dvh">
      <div className="px-2.5 max-[760px]:hidden">
        <div className="line-clamp-2 text-xl leading-tight font-bold tracking-[-0.015em]">{name}</div>
        <div className={`mt-0.5 text-[0.9375rem] ${statusClass}`}>{status}</div>
      </div>
      <div ref={nav} className="flex flex-col gap-0.5 max-[760px]:no-scrollbar max-[760px]:flex-row max-[760px]:overflow-x-auto">
        {TEAM.map(([key, who, what]) => {
          const on = agent === key;
          return (
            <Link key={key} href={`/clients/${id}/${key}${range ? `?range=${range}` : ""}`} aria-current={on ? "page" : undefined}
              className={`press flex min-h-[54px] w-full items-center gap-3 rounded-row px-2.5 py-[7px] text-left max-[760px]:w-auto max-[760px]:flex-none ${on ? "bg-selected" : ""}`}>
              <Emoji name={key} size={38} />
              <span className="flex flex-col leading-[1.3]">
                <span className="font-semibold whitespace-nowrap">{who}</span>
                <span className={`text-sm whitespace-nowrap ${on ? "text-text-soft" : "text-text-muted"}`}>{what}</span>
              </span>
            </Link>
          );
        })}
      </div>
      <div className="mt-auto px-2.5 text-sm text-text-muted max-[760px]:hidden">
        {footerWarn && <p className="mb-1 text-amber">{footerWarn}</p>}
        {footer.map((l) => <span key={l} className="block">{l}</span>)}
      </div>
    </nav>
    </div>
  );
}
