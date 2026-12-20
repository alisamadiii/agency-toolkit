import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/page/AutoRefresh";
import { Summary } from "@/components/ui";
import { businessFor } from "@/lib/business-data";
import { getClients } from "@/lib/data";
import { BusinessEditor } from "./editor";

export const metadata = { title: "Business · SEO Team" };

/** The Business tab (design spec 8c): the 7-step brand and Google Ads worksheet, one page, saved as you type. */
export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = (await getClients()).find((x) => x.id === id);
  if (!c) notFound();
  const data = await businessFor(c.id);
  const busy = data.drafts.some((d) => d.status === "waiting" || d.status === "running");
  // A finished Claude run changes the answers, so the editor starts again from the saved ones.
  const key = `${data.version}|${data.drafts.map((d) => `${d.id}:${d.status}`).join(",")}`;
  return (
    <>
      <Summary icon="biz" who="Business" what="Website, ads and emails">
        Who {c.name} serves and what to say to them. The answers feed the website, Google Ads and emails.
      </Summary>
      {/* The status line follows the job's stage, read every 1.5 seconds (design spec 8d). */}
      {busy && <AutoRefresh every={1500} />}
      <BusinessEditor key={key} clientId={c.id} businessName={data.details?.name || c.name} site={c.website} data={data} />
    </>
  );
}
