import { Info } from "lucide-react";
import { DATA_NOTES } from "@/lib/data-notes.ts";

/** A caution note about a currency's data (DESIGN.md: amber, with an icon). */
export function DataNote({
  code,
  className = "",
}: {
  code: string;
  className?: string;
}) {
  const note = DATA_NOTES[code];
  if (!note) return null;
  return (
    <p className={`t-small flex gap-2 ${className}`} data-testid="data-note">
      <Info
        aria-hidden
        className="mt-[calc(10*var(--u)-8*var(--u-icon))] size-4 shrink-0 text-caution"
      />
      <span>{note}</span>
    </p>
  );
}
