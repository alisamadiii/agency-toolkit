import { Bone, Loading, SummaryBones } from "@/components/page/Skeleton";

/** The Business tab while it loads: the progress card, the step list and one step's fields. */
export default function BusinessLoading() {
  return (
    <Loading label="Loading business answers">
      <SummaryBones />
      <div className="card flex flex-col gap-2.5 px-4 py-4"><Bone w={200} h={14} /><Bone h={6} round /><Bone w={260} h={11} /></div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="card flex flex-[0_0_232px] flex-col gap-1 p-2 max-[760px]:hidden">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="flex h-9 items-center gap-2.5 px-2"><Bone w={18} h={18} className="!rounded-[5px]" /><Bone w={`${75 - (i % 3) * 12}%`} h={11} /></div>)}
        </div>
        <div className="card flex min-w-0 flex-[1_1_420px] flex-col gap-4 p-5">
          <Bone w={220} h={16} /><Bone w="70%" h={11} />
          {[0, 1, 2].map((i) => <div key={i} className="flex flex-col gap-2"><Bone w={140} h={11} /><Bone h={36} className="!rounded-[7px]" /></div>)}
        </div>
      </div>
    </Loading>
  );
}
