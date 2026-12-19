"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ClientLogo } from "@/components/controls";
import { Icon, type IconName } from "@/components/Icon";
import { Bone } from "@/components/page/Skeleton";
import type { Status } from "@/lib/status";
import { tabFromPath } from "@/lib/tabs";
import { AddClient, type AddClientProps } from "./AddClient";
import { ThemeButton } from "./ThemeButton";

export type SidebarClient = { id: string; name: string; logo: string | null; status: Status };

const DOT: Record<Status, string> = { needs_you: "bg-bad", quick_win: "bg-warn", all_good: "bg-good", setting_up: "bg-line-strong" };
const DOT_WORD: Record<Status, string> = { needs_you: "needs you", quick_win: "quick win", all_good: "all good", setting_up: "setting up" };

/** The one sidebar (design spec 2): brand, search, nav, clients, foot. On a phone: a header with two rows that scroll sideways. */
export function Sidebar({ clients, drafts, add, foot }: { clients?: SidebarClient[]; drafts?: number; add?: AddClientProps; foot?: string[] }) {
  // No clients yet means the list is still loading: brand, search and nav show at once, the client rows as gray bars.
  const loading = !clients;
  const path = usePathname();
  const range = useSearchParams().get("range");
  const keep = range ? `?range=${range}` : "";
  const [q, setQ] = useState("");
  const [, section, openId] = path.split("/");
  const tab = tabFromPath(path) ?? "overview";
  const shown = !clients ? [] : q.trim() ? clients.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase())) : clients;
  const navRow = useRef<HTMLDivElement>(null);
  const clientRow = useRef<HTMLDivElement>(null);
  useEffect(() => { keepInView(navRow.current); keepInView(clientRow.current); }, [path]);

  return (
    <aside className="flex-[0_0_236px] border-r border-line bg-sidebar max-[760px]:max-w-full max-[760px]:min-w-0 max-[760px]:flex-[1_1_100%] max-[760px]:border-r-0 max-[760px]:border-b">
      <div className="flex flex-col gap-3 px-2.5 py-3 min-[761px]:sticky min-[761px]:top-0 min-[761px]:h-dvh max-[760px]:gap-1.5 max-[760px]:px-4 max-[760px]:pb-2">
        <div className="flex items-center gap-2.5 px-1">
          <Mark size={26} />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-sm font-semibold">SEO Team</span>
            <span className="block truncate text-xs text-text-muted">Ali Samadi Agency</span>
          </span>
          <ThemeButton />
        </div>

        <label className="relative block max-[760px]:hidden">
          <span className="sr-only">Search clients</span>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-text-muted"><Icon name="scout" size={14} /></span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients"
            className="field h-8 w-full rounded-[8px] !bg-card pr-2 pl-8" />
        </label>

        <div ref={navRow} className="flex flex-col gap-px max-[760px]:no-scrollbar max-[760px]:flex-row max-[760px]:gap-1 max-[760px]:overflow-x-auto">
          <NavItem href={`/${keep}`} on={path === "/"} icon="dashboard" label="Dashboard" />
          <NavItem href="/drafts" on={section === "drafts"} icon="drafts" label="Drafts"
            count={drafts ? drafts : undefined} />
          <NavItem href="/settings" on={section === "settings"} icon="settings" label="Settings" />
        </div>

        <div className="flex min-h-0 flex-1 flex-col max-[760px]:flex-none">
          <div className="px-2.5 pt-2 pb-1 text-[11.5px] font-semibold text-text-muted max-[760px]:hidden">Clients</div>
          {/* With 30 clients only this part scrolls, so Dashboard, Drafts and Settings stay in reach. */}
          <div ref={clientRow} className="flex min-h-0 flex-col gap-px overflow-y-auto max-[760px]:no-scrollbar max-[760px]:flex-row max-[760px]:gap-1 max-[760px]:overflow-x-auto max-[760px]:overflow-y-visible">
            {shown.map((c) => {
              const on = section === "clients" && openId === c.id;
              return (
                <Link key={c.id} href={`/clients/${c.id}/${tab}${keep}`} aria-current={on ? "page" : undefined}
                  aria-label={`${c.name}, ${DOT_WORD[c.status]}`} title={c.name}
                  className={`press flex h-8 flex-none items-center gap-2.5 rounded-control px-2.5 text-[13.5px] font-medium ${on ? "bg-selected text-text" : "text-text-soft hover:bg-hover"}`}>
                  <span className="max-[760px]:hidden"><ClientLogo src={c.logo} size={18} keepSpace /></span>
                  <span className="min-w-0 flex-1 truncate max-[760px]:max-w-[160px]">{c.name}</span>
                  <i aria-hidden className={`size-[7px] flex-none rounded-full ${DOT[c.status]}`} />
                </Link>
              );
            })}
            {loading && <ClientBones />}
            {!loading && q.trim() && !shown.length && <p className="px-2.5 py-1.5 text-[13px] text-text-muted">No client matches.</p>}
            {add && <AddClient {...add} variant="sidebar" />}
          </div>
        </div>

        {loading && <div aria-hidden className="flex flex-col gap-1.5 border-t border-line px-2.5 pt-3 max-[760px]:hidden"><Bone w="80%" h={10} /><Bone w="55%" h={10} /></div>}
        {foot && foot.length > 0 && (
          <div className="border-t border-line px-2.5 pt-3 text-xs leading-[1.5] text-text-muted max-[760px]:hidden">{foot.join(" · ")}</div>
        )}
      </div>
    </aside>
  );
}

/** Gray client rows while the list loads. */
function ClientBones() {
  return (
    <div role="status" aria-label="Loading clients" className="flex flex-col gap-px max-[760px]:flex-row max-[760px]:gap-1">
      {[70, 55, 80, 62, 48].map((w, i) => (
        <div key={i} className="flex h-8 flex-none items-center gap-2.5 px-2.5 max-[760px]:w-[110px]">
          <span className="max-[760px]:hidden"><Bone w={18} h={18} className="!rounded-[5px]" /></span>
          <Bone w={`${w}%`} h={11} />
        </div>
      ))}
    </div>
  );
}

function NavItem({ href, on, icon, label, count }: { href: string; on: boolean; icon: IconName; label: string; count?: number }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined} aria-label={count ? `${label}, ${count} waiting` : label}
      className={`press flex h-8 flex-none items-center gap-[9px] rounded-control px-2.5 text-[13.5px] font-medium ${on ? "bg-selected text-text" : "text-text-soft hover:bg-hover"}`}>
      <span className="text-text-muted"><Icon name={icon} /></span>
      <span className="flex-1">{label}</span>
      {count !== undefined && <span aria-hidden className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold text-on-accent">{count}</span>}
    </Link>
  );
}

/** The coral mark with a dark trend line. */
export function Mark({ size }: { size: number }): ReactNode {
  return (
    <svg viewBox="0 0 26 26" width={size} height={size} aria-hidden className="flex-none">
      <rect width="26" height="26" rx="7" fill="var(--accent)" />
      <path d="M7 16.5l4-4 3 3 5-5.5M15.5 10H19v3.5" fill="none" stroke="var(--on-accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Phone only: scroll the sideways row (never the page) so the open item shows. */
export function keepInView(bar: HTMLElement | null) {
  if (!bar || !matchMedia("(max-width: 760px)").matches) return;
  const el = bar.querySelector<HTMLElement>('[aria-current="page"]');
  if (!el) return;
  const r = el.getBoundingClientRect(), b = bar.getBoundingClientRect();
  if (r.left < b.left || r.right > b.right) bar.scrollLeft += r.left - b.left - 16;
}
