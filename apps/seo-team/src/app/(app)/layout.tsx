import { Suspense } from "react";
import { Rail } from "@/components/shell/Rail";
import { draftsReady, getClients, getFoundSites } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Two bars on the left: clients in the rail, the team in the sidebar (client pages only). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [clients, sites, drafts] = await Promise.all([getClients(), getFoundSites(), draftsReady()]);
  return (
    <div className="flex min-h-dvh flex-wrap content-start bg-page min-[761px]:flex-nowrap">
      <Suspense>
        <Rail
          clients={clients.map((c) => ({ id: c.id, name: c.name, logo: c.logoPath, needsYou: c.status === "needs_you" }))}
          drafts={drafts}
          add={sites}
        />
      </Suspense>
      {children}
    </div>
  );
}
