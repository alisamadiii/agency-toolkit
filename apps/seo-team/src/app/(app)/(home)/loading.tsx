import { Main } from "@/components/page/Main";
import { Bone, CardBones, Loading, NumberBones, SummaryBones } from "@/components/page/Skeleton";

/** The dashboard while it loads: the top bar shows at once, the content as gray shapes. */
export default function DashboardLoading() {
  return (
    <Main crumbs={[{ label: "SEO Team" }, { label: "Dashboard" }]} range="7d">
      <Loading label="Loading the dashboard">
        <Bone w={260} h={24} />
        <SummaryBones />
        <NumberBones />
        <CardBones rows={5} />
        <CardBones rows={4} />
      </Loading>
    </Main>
  );
}
