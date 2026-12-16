"use client";
import { ConsentGate, openPreferences } from "site-widgets/react";

export function Embed() {
  return (
    <ConsentGate category="marketing" fallback={<button onClick={openPreferences}>Allow marketing cookies to see the video</button>}>
      <p id="embed">🎬 Video embed loaded</p>
    </ConsentGate>
  );
}
