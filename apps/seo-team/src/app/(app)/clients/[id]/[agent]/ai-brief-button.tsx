"use client";
import { useState } from "react";

/** Copies the brief for an AI coding tool, or saves it as a Markdown file. Quiet: coral is for the first suggestion. */
export function AiBriefButton({ text, file }: { text: string; file: string }) {
  const [done, setDone] = useState<string | null>(null);
  const copy = async () => { await navigator.clipboard.writeText(text); setDone("✓ Copied. Paste it into Claude Code in the site's repo."); };
  const save = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    a.download = file;
    a.click();
    URL.revokeObjectURL(a.href);
    setDone(`✓ Saved ${file}`);
  };
  return (
    <div className="flex flex-col items-end gap-1 max-[760px]:items-start">
      <div className="flex gap-2">
        <button type="button" onClick={copy} className="btn btn-quiet">Copy for AI</button>
        <button type="button" onClick={save} aria-label="Save the brief as a Markdown file" className="btn btn-quiet">Save .md</button>
      </div>
      {done && <span role="status" className="text-xs text-good">{done}</span>}
    </div>
  );
}
