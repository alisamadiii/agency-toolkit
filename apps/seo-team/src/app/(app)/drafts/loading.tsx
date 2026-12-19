import { Main } from "@/components/page/Main";
import { PageTitle } from "@/components/ui";
import { Bone, CardBones, Loading } from "@/components/page/Skeleton";

export default function DraftsLoading() {
  return (
    <Main crumbs={[{ label: "SEO Team", href: "/" }, { label: "Drafts" }]}>
      <PageTitle lead={<Bone w={300} h={13} className="mt-1.5" />}>Drafts</PageTitle>
      <Loading label="Loading drafts">
        <div className="flex flex-wrap items-start gap-5">
          <CardBones rows={5} className="flex-[0_1_340px] max-[760px]:flex-[1_1_100%]" />
          <div className="card flex min-w-0 flex-[1_1_420px] flex-col gap-3 p-5">
            <Bone w="60%" h={18} /><Bone w="30%" h={11} />
            <div className="mt-2 flex flex-col gap-2">{[95, 88, 92, 70, 85, 60].map((w, i) => <Bone key={i} w={`${w}%`} h={12} />)}</div>
          </div>
        </div>
      </Loading>
    </Main>
  );
}
