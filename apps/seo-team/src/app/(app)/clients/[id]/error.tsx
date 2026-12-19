"use client";
import { Problem } from "@/components/page/Problem";

/** One client tab broke: the client header and tabs stay, so the other tabs are one click away. */
export default function ClientTabError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <Problem title="This tab could not load" retry={retry} digest={error.digest} />;
}
