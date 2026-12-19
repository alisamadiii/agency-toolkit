"use client";
import { useSyncExternalStore } from "react";
import { Icon } from "@/components/Icon";

const read = () => document.documentElement.dataset.theme === "dark";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Moon in light, sun in dark. Switches at once, no reload, and remembers the choice for a year. */
export function ThemeButton() {
  const dark = useSyncExternalStore(subscribe, read, () => false);
  const flip = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    listeners.forEach((fn) => fn());
  };
  return (
    <button type="button" onClick={flip} aria-label={dark ? "Switch to light" : "Switch to dark"} title={dark ? "Light" : "Dark"}
      className="press grid size-[30px] flex-none place-items-center rounded-control text-text-muted hover:bg-hover hover:text-text">
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );
}
