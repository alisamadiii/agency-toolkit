import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Sidebar } from "@/components/shell/Sidebar";
import { getClients, getSettings, type ClientWithStatus } from "@/lib/data";
import { longDay, shortDay, wallClock } from "@/lib/dates";
import { STATUS } from "@/lib/words";
import { NewClient } from "./new-client";
import { SetupOrPage } from "./setup-or-page";

export default async function ClientLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [clients, s] = await Promise.all([getClients(), getSettings()]);
  const c = clients.find((x) => x.id === id);
  if (!c) notFound();
  // Until the first report, the client has one page that says what is set up.
  if (c.status === "setting_up") return <SetupOrPage setup={<NewClient client={c} />}>{children}</SetupOrPage>;
  const { footer, warn } = checkedLines(c, s.timeZone);
  return (
    <>
      <Suspense>
        <Sidebar id={c.id} name={c.name} site={c.homeUrl ?? `https://${c.website}/`} logo={c.logoPath} status={STATUS[c.status].label} statusClass={STATUS[c.status].className} footer={footer} footerWarn={warn} />
      </Suspense>
      {children}
    </>
  );
}

/** "Checked today at 7:00 AM." and "Google data to Dec 14.", or the failed-check warning. */
function checkedLines(c: ClientWithStatus, timeZone: string) {
  const footer: string[] = [];
  const latest = c.collects[0];
  const lastOk = c.collects.find((r) => r.ok);
  let warn: string | undefined;
  if (latest?.ok === false) warn = lastOk ? `! Last check failed. Showing ${longDay(lastOk.forDay)}.` : "! Last check failed.";
  if (lastOk?.endedAt) {
    const today = wallClock(new Date(), timeZone).day;
    const at = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(lastOk.endedAt);
    footer.push(lastOk.forDay === today ? `Checked today at ${at}.` : `Checked ${longDay(lastOk.forDay)} at ${at}.`);
  }
  const last = c.days.at(-1)?.day;
  if (last) footer.push(`Google data to ${shortDay(last)}.`);
  return { footer, warn };
}
