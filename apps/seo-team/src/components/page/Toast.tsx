"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Icon } from "@/components/Icon";

type Note = { id: number; text: string };
const Ctx = createContext<(text: string) => void>(() => {});

/** One quiet notice at the bottom when something the owner pressed did not work. Goes away by itself. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [note, setNote] = useState<Note | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((text: string) => {
    clearTimeout(timer.current);
    setNote({ id: Date.now(), text });
    timer.current = setTimeout(() => setNote(null), 6000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Ctx.Provider value={say}>
      {children}
      <div aria-live="assertive" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        {note && (
          <div key={note.id} role="alert" className="card pointer-events-auto flex max-w-[460px] items-center gap-2.5 px-3.5 py-2.5 text-[13px] shadow-lg">
            <span className="flex-none text-warn"><Icon name="alert" size={16} /></span>
            <span className="min-w-0 flex-1">{note.text}</span>
            <button type="button" onClick={() => setNote(null)} aria-label="Close" className="btn btn-quiet !min-h-7 !px-1.5"><Icon name="x" size={14} /></button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

/** Next's own signals (redirect, not found) travel as errors. Let them through. */
const isNextSignal = (e: unknown) => typeof (e as { digest?: unknown })?.digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_");

/**
 * A button's server action: `pending` while it runs, and a notice instead of a broken page when it fails.
 * `run(fn, "Could not save the note.")`. The default words fit most buttons.
 */
export function useAction(): [boolean, (fn: () => Promise<unknown> | unknown, failed?: string) => void] {
  const [pending, start] = useTransition();
  const say = useToast();
  const run = useCallback((fn: () => Promise<unknown> | unknown, failed = "That did not work. Nothing changed. Try again.") => {
    start(async () => {
      try { await fn(); } catch (e) {
        if (isNextSignal(e)) throw e;
        say(failed);
      }
    });
  }, [say]);
  return [pending, run];
}
