"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ClientLogo, Emoji } from "@/components/controls";
import { AddClient, type AddClientProps } from "./AddClient";

export type RailClient = { id: string; name: string; logo: string | null; needsYou: boolean };

const AGENTS = new Set(["sunny", "scout", "pulse", "atlas", "penny", "fixer"]);

/** The 92 wide bar of clients. On a phone it becomes a row that scrolls sideways. */
export function Rail({ clients, drafts, add }: { clients: RailClient[]; drafts: number; add: AddClientProps }) {
  const path = usePathname();
  const nav = useRef<HTMLElement>(null);
  // On a phone the bar scrolls sideways: keep the open item in view.
  useEffect(() => { keepInView(nav.current); }, [path]);
  const params = useSearchParams();
  const range = params.get("range");
  const keep = range ? `?range=${range}` : "";
  const [, section, openId, agent] = path.split("/");
  const sameAgent = section === "clients" && AGENTS.has(agent) ? agent : "sunny";

  return (
    <div className="flex-[0_0_92px] bg-rail max-[760px]:max-w-full max-[760px]:min-w-0 max-[760px]:flex-[1_1_100%]">
    <nav ref={nav} aria-label="Clients" className="flex flex-col items-center gap-1.5 px-1.5 py-[22px] max-[760px]:no-scrollbar max-[760px]:flex-row max-[760px]:overflow-x-auto max-[760px]:p-2.5 min-[761px]:sticky min-[761px]:top-0 min-[761px]:max-h-dvh">
      <Item href={`/${keep}`} on={path === "/"} label="Dashboard" icon={<Emoji name="dashboard" size={46} />} />
      <Item href="/drafts" on={section === "drafts"} label="Drafts" icon={<Emoji name="drafts" size={46} />} badge={drafts > 0 ? String(drafts) : undefined} badgeLabel={`${drafts} drafts waiting`} />
      {/* With many clients only this part scrolls, so Dashboard, Drafts and Settings stay in reach. */}
      <div className="flex min-h-0 flex-col items-center gap-1.5 max-[760px]:contents min-[761px]:no-scrollbar min-[761px]:-my-1 min-[761px]:overflow-y-auto min-[761px]:py-1">
      {clients.map((c) => (
        <Item key={c.id} href={`/clients/${c.id}/${sameAgent}${keep}`} on={section === "clients" && openId === c.id} label={c.name}
          short={c.name.split(/\s+/)[0]} icon={c.logo ? <ClientLogo src={c.logo} size={46} /> : null}
          badge={c.needsYou ? "!" : undefined} badgeLabel="needs you" />
      ))}
      <AddClient {...add} />
      </div>
      <Item href="/settings" on={section === "settings"} label="Settings" icon={<Emoji name="settings" size={46} />} />
    </nav>
    </div>
  );
}

function Item({ href, on, label, short, icon, badge, badgeLabel }: { href: string; on: boolean; label: string; short?: string; icon: ReactNode; badge?: string; badgeLabel?: string }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined} aria-label={badge ? `${label}, ${badgeLabel}` : label} title={label}
      className={`press relative flex w-20 flex-none flex-col items-center gap-1.5 rounded-rail-item py-2 text-[0.8125rem] leading-[1.2] font-medium ${on ? "bg-selected text-text" : "text-text-muted"}`}>
      {icon}
      <span className={`block max-w-[72px] truncate ${icon ? "" : "py-2.5"}`}>{short ?? label}</span>
      {badge && (
        <span aria-hidden className="absolute top-0.5 right-2.5 grid size-5 place-items-center rounded-full bg-red text-[0.8125rem] font-bold text-well ring-3 ring-rail">{badge}</span>
      )}
    </Link>
  );
}

/** Phone only: scroll the sideways bar (never the page) so the open item shows. */
export function keepInView(bar: HTMLElement | null) {
  if (!bar || !matchMedia("(max-width: 760px)").matches) return;
  const el = bar.querySelector<HTMLElement>('[aria-current="page"]');
  if (!el) return;
  const r = el.getBoundingClientRect(), b = bar.getBoundingClientRect();
  if (r.left < b.left || r.right > b.right) bar.scrollLeft += r.left - b.left - 16;
}
