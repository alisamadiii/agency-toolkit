import { redirect } from "next/navigation";

export default async function ClientHome({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/clients/${(await params).id}/overview`);
}
