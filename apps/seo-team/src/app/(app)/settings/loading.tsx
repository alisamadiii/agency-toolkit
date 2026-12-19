import { Main } from "@/components/page/Main";
import { PageTitle } from "@/components/ui";
import { CardBones, Loading } from "@/components/page/Skeleton";

export default function SettingsLoading() {
  return (
    <Main crumbs={[{ label: "SEO Team", href: "/" }, { label: "Settings" }]}>
      <PageTitle lead="Choose when the team works and where the report goes. Changes save by themselves.">Settings</PageTitle>
      <Loading label="Loading settings">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] items-start gap-5">
          <CardBones rows={4} /><CardBones rows={5} /><CardBones rows={1} /><CardBones rows={3} />
        </div>
      </Loading>
    </Main>
  );
}
