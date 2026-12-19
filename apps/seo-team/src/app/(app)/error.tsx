"use client";
import { Content } from "@/components/page/Main";
import { Problem } from "@/components/page/Problem";

/** A page under the sidebar broke: the sidebar stays, the page shows what to do. */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="max-w-full min-w-0 flex-[999_1_560px]">
      <div className="topbar sticky top-0 z-[2] min-h-[52px] border-b border-line max-[760px]:hidden" />
      <Content><Problem retry={retry} digest={error.digest} /></Content>
    </main>
  );
}
