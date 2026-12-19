import { Suspense } from "react";
import { ToastProvider } from "@/components/page/Toast";
import { Sidebar } from "@/components/shell/Sidebar";
import { draftsReady, getClients, getFoundSites, getSettings, type ClientWithStatus } from "@/lib/data";
import { longDay, shortDay, wallClock } from "@/lib/dates";

export const dynamic = "force-dynamic";

/**
 * One sidebar on the left: the app, then every client. The team is tabs on each client.
 * Nothing here waits for data: the sidebar and each page stream in, so the frame shows at once.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-wrap content-start bg-page min-[761px]:flex-nowrap">
        <Suspense fallback={<Sidebar />}>
          <SidebarWithData />
        </Suspense>
        {children}
      </div>
    </ToastProvider>
  );
}

async function SidebarWithData() {
  const [clients, sites, drafts, s] = await Promise.all([getClients(), getFoundSites(), draftsReady(), getSettings()]);
  return (
    <Sidebar
      clients={clients.map((c) => ({ id: c.id, name: c.name, logo: c.logoPath, status: c.status }))}
      drafts={drafts}
      add={sites}
      foot={checkedLines(clients, s.timeZone)}
    />
  );
}

/** "Checked today at 7:00 AM" and "Google data to Dec 14", from the newest check of any client. */
function checkedLines(clients: ClientWithStatus[], timeZone: string): string[] {
  const out: string[] = [];
  const lastOk = clients.flatMap((c) => c.collects.filter((r) => r.ok && r.endedAt)).sort((a, b) => b.endedAt!.getTime() - a.endedAt!.getTime())[0];
  if (lastOk?.endedAt) {
    const today = wallClock(new Date(), timeZone).day;
    const at = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(lastOk.endedAt);
    out.push(lastOk.forDay === today ? `Checked today at ${at}` : `Checked ${longDay(lastOk.forDay)} at ${at}`);
  }
  const last = clients.map((c) => c.days.at(-1)?.day).filter((d): d is string => !!d).sort().at(-1);
  if (last) out.push(`Google data to ${shortDay(last)}`);
  return out;
}
