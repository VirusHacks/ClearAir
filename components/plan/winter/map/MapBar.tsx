"use client";

import type { ReactNode } from "react";
import { ArrowLeft, Search } from "lucide-react";
import type { Lang } from "@/lib/cold/copy";
import { winterCopy } from "@/lib/cold/copy";

type Props = {
  lang: Lang;
  districtLabel: string;
  onSearch: () => void;
  onBack?: () => void;
  askMic: ReactNode;
};

/**
 * Top search bar for the Map tab: search trigger (`#ca-street-search`),
 * optional back button (`#ca-street-back`) when drilled in from another tab,
 * and the embedded Ask ClearAir mic button (`#ca-map-ask`).
 */
export function MapBar({ lang, districtLabel, onSearch, onBack, askMic }: Props) {
  const t = winterCopy(lang);
  return (
    <div className="ca-map-bar ca-surface">
      {onBack && (
        <button id="ca-street-back" type="button" className="ca-map-bar-back" onClick={onBack} aria-label={t.city.returnLabel}>
          <ArrowLeft size={18} aria-hidden />
        </button>
      )}
      <button id="ca-street-search" type="button" className="ca-map-bar-search" onClick={onSearch}>
        <Search size={17} aria-hidden />
        <span>{t.city.searchIn(districtLabel)}</span>
      </button>
      {askMic}
    </div>
  );
}
