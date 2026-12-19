import { Bone, TabBones } from "@/components/page/Skeleton";
import { Content } from "@/components/page/Main";

/** Opening another client: an empty top bar and the header shape, then the tab shapes. */
export default function ClientLoading() {
  return (
    <main className="max-w-full min-w-0 flex-[999_1_560px]">
      <div className="topbar sticky top-0 z-[2] flex min-h-[52px] items-center gap-3 border-b border-line px-7 py-2 max-[760px]:hidden"><Bone w={220} h={12} /></div>
      <div className="mx-auto max-w-[1240px] px-7 pt-6 max-[760px]:px-4 max-[760px]:pt-4">
        <div className="flex items-center gap-3.5">
          <Bone w={40} h={40} className="!rounded-[9px]" />
          <div className="flex flex-col gap-2"><Bone w={200} h={18} /><Bone w={280} h={11} /></div>
        </div>
        <div className="mt-4 flex h-10 items-center gap-[22px] overflow-hidden border-b border-line">
          {[70, 70, 60, 70, 72, 56, 58, 36, 62].map((w, i) => <Bone key={i} w={w} h={11} />)}
        </div>
      </div>
      <Content><TabBones /></Content>
    </main>
  );
}
