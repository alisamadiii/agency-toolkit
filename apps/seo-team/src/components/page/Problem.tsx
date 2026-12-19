"use client";
import Link from "next/link";
import { IconSquare } from "@/components/ui";

/**
 * The card a page shows when it could not load. Never shows the raw error: the server hides it anyway,
 * and the short code matches the server log.
 */
export function Problem({ title = "This page could not load", retry, digest, home = true }: { title?: string; retry?: () => void; digest?: string; home?: boolean }) {
  return (
    <section role="alert" className="card flex flex-col items-center px-6 py-12 text-center max-[760px]:py-9">
      <IconSquare name="alert" tone="warn" size={40} />
      <h2 className="mt-3.5 text-[15px] font-semibold">{title}</h2>
      <p className="mt-1 max-w-[420px] text-[13.5px] leading-[1.5] text-text-muted">
        Nothing was lost. It is often a short hiccup with the database or Google. Try again in a moment.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {retry && <button type="button" onClick={retry} className="btn btn-primary">Try again</button>}
        {home && <Link href="/" className="btn btn-secondary">Go to the dashboard</Link>}
      </div>
      {digest && <p className="mt-4 text-xs text-text-muted">Code {digest}</p>}
    </section>
  );
}
