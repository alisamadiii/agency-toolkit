"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { ClientLogo } from "@/components/controls";
import { Icon } from "@/components/Icon";
import { Pill, type ToneName } from "@/components/ui";
import { parseRange } from "@/lib/words";
import { RANGED, TABS, tabFromPath, tabLabel } from "@/lib/tabs";
import { keepInView } from "./Sidebar";
import { TopBar } from "./TopBar";

export type ClientHeadProps = {
  id: string; name: string; logo: string | null; site: string; domain: string;
  status: { label: string; tone: ToneName }; connected: string; warn?: string; settingUp: boolean;
};

const CONTEXT: Record<string, string> = { local: "Saved in Client Hub", log: "Times are Florida time", business: "Saved for this client" };

/** The client's top bar, header and tabs (design spec 2). Switching client keeps the same tab open. */
export function ClientHead(p: ClientHeadProps) {
  return <Suspense><Head {...p} /></Suspense>;
}

function Head({ id, name, logo, site, domain, status, connected, warn, settingUp }: ClientHeadProps) {
  const path = usePathname();
  const params = useSearchParams();
  const tab = tabFromPath(path) ?? "overview";
  const range = parseRange(params.get("range") ?? undefined);
  const keep = params.get("range") ? `?range=${params.get("range")}` : "";
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => { keepInView(tabs.current); }, [path]);
  const ranged = RANGED.has(tab) && !settingUp;
  return (
    <>
      <TopBar crumbs={[{ label: "Clients", href: "/" }, { label: name, href: `/clients/${id}/overview${keep}` }, { label: settingUp ? "Setting up" : tabLabel(tab) }]}
        context={ranged ? "Compared with the period before" : CONTEXT[tab]} range={ranged ? range : undefined} />
      <div className="mx-auto max-w-[1240px] px-7 pt-6 max-[760px]:px-4 max-[760px]:pt-4">
        <header className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
          {logo && <span className="overflow-hidden rounded-[9px] border border-line"><ClientLogo src={logo} size={40} /></span>}
          <div className="min-w-0 flex-[1_1_260px]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="line-clamp-2 text-xl font-semibold tracking-[-0.01em] break-words">{name}</h1>
              <Pill tone={status.tone}>{status.label}</Pill>
            </div>
            <p className="mt-0.5 truncate text-[13px] text-text-muted">
              <a href={site} target="_blank" rel="noreferrer" className="hover:text-text hover:underline">{domain}</a> · {connected}
            </p>
            {warn && <p className="mt-0.5 text-[13px] text-warn">{warn}</p>}
          </div>
          <div className="flex items-center gap-2">
            {(tab === "overview" || tab === "local") && !settingUp && (
              <Link href={`/clients/${id}/rankings`} className="btn btn-secondary"><Icon name="atlas" />See local rankings</Link>
            )}
            <Link href={`/clients/${id}/settings`} aria-current={tab === "settings" ? "page" : undefined} aria-label={`${name} settings`} title="Client settings"
              className={`btn btn-quiet !px-2 ${tab === "settings" ? "bg-selected text-text" : ""}`}><Icon name="settings" /></Link>
          </div>
        </header>
        {!settingUp && (
          <nav ref={tabs} aria-label={`${name} tabs`} className="no-scrollbar mt-4 flex gap-[22px] overflow-x-auto border-b border-line">
            {TABS.map((t) => {
              const on = t.slug === tab;
              return (
                <Link key={t.slug} href={`/clients/${id}/${t.slug}${RANGED.has(t.slug) ? keep : ""}`} aria-current={on ? "page" : undefined}
                  className={`relative flex h-10 flex-none items-center gap-2 text-[13.5px] font-medium whitespace-nowrap ${on ? "text-text" : "text-text-muted hover:text-text"}`}>
                  <Icon name={t.icon} />{t.label}
                  {on && <span aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </>
  );
}
