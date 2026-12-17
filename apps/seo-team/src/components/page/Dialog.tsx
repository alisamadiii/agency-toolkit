"use client";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE = "a[href], input:not([type=hidden]):not([disabled]), select, textarea, button:not([disabled]), [tabindex='0']";

/**
 * A sheet over the page, rendered in <body> so no sticky parent clips it. Escape and the backdrop close it,
 * Tab stays inside, and focus goes back to what opened it.
 */
export function Dialog({ label, onClose, className, children, start }: { label: string; onClose: () => void; className: string; children: ReactNode; start?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    (box.current?.querySelector<HTMLElement>(start ?? FOCUSABLE) ?? box.current)?.focus();
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = scroll; opener?.focus?.(); };
  }, [start]);
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); }
    if (e.key !== "Tab" || !box.current) return;
    const all = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = all[0], last = all.at(-1);
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
  };
  return createPortal(
    <div className="fixed inset-0 z-20 bg-black/60" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onKeyDown={keys} className={`animate-rise outline-none ${className}`}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
