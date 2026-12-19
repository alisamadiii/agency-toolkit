"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment } from "react";
import { Segmented } from "@/components/controls";
import type { RangeId } from "@/lib/periods";
import { parseRange } from "@/lib/words";

const OPTIONS: { id: RangeId; label: string }[] = [{ id: "7d", label: "7 days" }, { id: "28d", label: "28 days" }, { id: "3m", label: "3 months" }];

export type Crumb = { label: string; href?: string };

/** 52 high, sticky, blurred. Left: the breadcrumb. Right: context text and the range control. `range` turns the control on; its value comes from the URL, so a loading page shows it right. */
export function TopBar({ crumbs, context, range, hideOnPhone }: { crumbs: Crumb[]; context?: string; range?: RangeId; hideOnPhone?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const pick = (id: RangeId) => {
    const next = new URLSearchParams(params);
    if (id === "7d") next.delete("range"); else next.set("range", id);
    router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
    return (
    <div className={`topbar sticky top-0 z-[2] flex min-h-[52px] items-center justify-between gap-3 border-b border-line px-7 py-2 max-[760px]:justify-end max-[760px]:px-4 ${!range || hideOnPhone ? "max-[760px]:hidden" : ""}`}>
      <nav aria-label="Breadcrumb" className="min-w-0 truncate text-[13px] max-[760px]:hidden">
        {crumbs.map((c, i) => (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden className="mx-2 text-line-strong">/</span>}
            {c.href ? <Link href={c.href} className="text-text-muted hover:text-text">{c.label}</Link>
              : <span aria-current={i === crumbs.length - 1 ? "page" : undefined} className={i === crumbs.length - 1 ? "font-medium" : "text-text-muted"}>{c.label}</span>}
          </Fragment>
        ))}
      </nav>
      <div className="flex min-w-0 items-center gap-3">
        {context && <span className="truncate text-xs text-text-muted max-[760px]:hidden">{context}</span>}
        {range && <Segmented label="Time range" value={parseRange(params.get("range") ?? undefined)} options={OPTIONS} onChange={pick} />}
      </div>
    </div>
  );
}
