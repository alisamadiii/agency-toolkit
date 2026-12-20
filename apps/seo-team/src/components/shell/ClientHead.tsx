"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useSyncExternalStore } from "react";
import { ClientLogo } from "@/components/controls";
import { Icon } from "@/components/Icon";
import { Pill, type ToneName } from "@/components/ui";
import { parseRange } from "@/lib/words";
import { crumbs, groupOf, GROUPS, openGroup, RANGED, tabFromPath } from "@/lib/tabs";
import { keepInView } from "./Sidebar";
import { TopBar } from "./TopBar";

export type ClientHeadProps = {
  id: string; name: string; logo: string | null; site: string; domain: string;
  status: { label: string; tone: ToneName }; connected: string; warn?: string; settingUp: boolean;
};

const CONTEXT: Record<string, string> = { local: "Saved in Client Hub", activity: "Times are Florida time", business: "Saved for this client" };
const LAST_KEY = "seo-team:last-sub";

/** The sub-tab used last in each main tab, for this browser session. Storage can be blocked; then nothing is remembered. */
const listeners = new Set<() => void>();
const readLast = () => { try { return sessionStorage.getItem(LAST_KEY) ?? "{}"; } catch { return "{}"; } };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

function useLastSub(view: string): Record<string, string> {
  useEffect(() => {
    const g = groupOf(view);
    if (!g || g.subs.length < 2) return;
    try { sessionStorage.setItem(LAST_KEY, JSON.stringify({ ...JSON.parse(readLast()), [g.id]: view })); } catch {}
    listeners.forEach((fn) => fn());
  }, [view]);
  const raw = useSyncExternalStore(subscribe, readLast, () => "{}");
  try { return JSON.parse(raw); } catch { return {}; }
}

/** The client's top bar, header, 5 main tabs and sub-tabs (design spec 7). Switching client keeps the same sub-tab open. */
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
  const last = useLastSub(tab);
  const group = groupOf(tab);
  const viewHref = (v: string) => `/clients/${id}/${v}${RANGED.has(v) ? keep : ""}`;
  return (
    <>
      <TopBar crumbs={[{ label: "Clients", href: "/" }, { label: name, href: `/clients/${id}/overview${keep}` }, ...(settingUp ? [{ label: "Setting up" }] : crumbs(tab).map((label) => ({ label })))]}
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
              <Link href={`/clients/${id}/google`} className="btn btn-secondary max-[760px]:hidden"><Icon name="atlas" />See local rankings</Link>
            )}
            {!settingUp && (
              <Link href={`/clients/${id}/activity`} aria-current={tab === "activity" ? "page" : undefined} aria-label="Activity" title="What the team did"
                className={`btn btn-secondary max-[760px]:!px-2 ${tab === "activity" ? "bg-selected" : ""}`}><Icon name="log" /><span className="max-[760px]:hidden">Activity</span></Link>
            )}
            <Link href={`/clients/${id}/settings`} aria-current={tab === "settings" ? "page" : undefined} aria-label={`${name} settings`} title="Client settings"
              className={`btn btn-quiet !px-2 ${tab === "settings" ? "bg-selected text-text" : ""}`}><Icon name="settings" /></Link>
          </div>
        </header>
        {!settingUp && (
          <nav ref={tabs} aria-label={`${name} tabs`} className="no-scrollbar mt-4 flex gap-[22px] overflow-x-auto border-b border-line max-[760px]:gap-4">
            {GROUPS.map((g) => {
              const on = g.id === group?.id;
              const to = openGroup(g.id, last);
              return (
                <Link key={g.id} href={viewHref(to)} aria-current={on && g.subs.length === 1 ? "page" : undefined}
                  className={`relative flex h-10 flex-none items-center gap-2 text-[13.5px] font-medium whitespace-nowrap ${on ? "text-text" : "text-text-muted hover:text-text"}`}>
                  <span className="max-[760px]:hidden"><Icon name={g.icon} /></span>{g.label}
                  {on && <span aria-hidden className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
                </Link>
              );
            })}
          </nav>
        )}
        {!settingUp && group && group.subs.length > 1 && (
          <nav aria-label={`${group.label} views`} className="no-scrollbar mt-3.5 overflow-x-auto">
            <div className="inline-flex rounded-segment bg-selected p-0.5">
              {group.subs.map((s) => {
                const on = s.view === tab;
                return (
                  <Link key={s.view} href={viewHref(s.view)} aria-current={on ? "page" : undefined}
                    className={`flex h-[26px] items-center whitespace-nowrap rounded-md px-[11px] text-[12.5px] font-medium ${on ? "bg-card text-text shadow-sm" : "text-text-muted hover:text-text"}`}>{s.label}</Link>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </>
  );
}
