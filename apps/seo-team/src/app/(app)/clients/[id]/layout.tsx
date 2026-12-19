import { notFound } from "next/navigation";
import { Content } from "@/components/page/Main";
import { ClientHead } from "@/components/shell/ClientHead";
import { getClients } from "@/lib/data";
import { longDay } from "@/lib/dates";
import { STATUS } from "@/lib/words";
import { NewClient } from "./new-client";
import { SetupOrPage } from "./setup-or-page";

export default async function ClientLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const settingUp = c.status === "setting_up";
  const latest = c.collects[0];
  const lastOk = c.collects.find((r) => r.ok);
  const warn = latest?.ok === false ? (lastOk ? `! Last check failed. Showing ${longDay(lastOk.forDay)}.` : "! Last check failed.") : undefined;
  const have = [c.gscProperty && "Search Console", c.gaProperty && "Analytics"].filter(Boolean);
  const connected = have.length ? `${have.join(" and ")} connected` : "Nothing from Google connected";
  return (
    <main className="max-w-full min-w-0 flex-[999_1_560px]">
      <ClientHead id={c.id} name={c.name} logo={c.logoPath} site={c.homeUrl ?? `https://${c.website}/`} domain={c.website}
        status={{ label: STATUS[c.status].label, tone: STATUS[c.status].tone }} connected={connected} warn={warn} settingUp={settingUp} />
      {/* Until the first report, the client has one page that says what is set up. Settings still opens. */}
      <Content>{settingUp ? <SetupOrPage setup={<NewClient client={c} />}>{children}</SetupOrPage> : children}</Content>
    </main>
  );
}
