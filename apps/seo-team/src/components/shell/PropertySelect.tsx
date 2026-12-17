"use client";
import { Select } from "@/components/controls";
import type { PropertyGroups } from "@/lib/sites";

/**
 * Every Search Console or Analytics property, the ones that fit the website first. Nothing is hidden and nothing
 * is picked for the owner: "Choose…" until there is exactly one exact match.
 */
export function PropertySelect({ id, name, value, groups, onChange }: { id: string; name: string; value: string; groups: PropertyGroups; onChange: (v: string) => void }) {
  return (
    <Select id={id} name={name} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{value ? "Not connected" : "Choose… (or leave not connected)"}</option>
      {groups.matches.length > 0 && (
        <optgroup label="Matches this website">
          {groups.matches.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </optgroup>
      )}
      {groups.others.length > 0 && (
        <optgroup label="All other properties">
          {groups.others.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </optgroup>
      )}
    </Select>
  );
}

/** "! This … is for another website." when the chosen property is not among the matches. */
export function propertyWarning(kind: "gsc" | "ga" | "gbp", value: string, groups: PropertyGroups): string | null {
  if (!value || groups.matches.some((o) => o.id === value)) return null;
  return kind === "gsc" ? "! This Search Console property is for another domain." : kind === "ga" ? "! This Analytics property is for another website." : "! This Business Profile links to another website.";
}
