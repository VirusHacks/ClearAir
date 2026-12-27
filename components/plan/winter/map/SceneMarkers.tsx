"use client";

import type { RefObject } from "react";
import { BedDouble } from "lucide-react";
import type { CityPin } from "@/lib/cold/city-places";
import type { Lang } from "@/lib/cold/copy";
import { winterCopy } from "@/lib/cold/copy";
import type { LiveSnapshot } from "@/types/live";
import { PlaceIcon, PlaceReading } from "../Journey";
import type { PlacedMarker } from "./main-action";

const fullness = (s: NonNullable<CityPin["shelter"]>) =>
  !s.lastNight ? "unknown" : s.lastNight.used >= s.capacity ? "full" : s.lastNight.used >= s.capacity * 0.85 ? "busy" : "space";

export function SceneMarkers({
  markerRoot,
  markers,
  selectedId,
  snapshot,
  now,
  lang,
  inert,
  onSelect,
}: {
  markerRoot: RefObject<HTMLDivElement | null>;
  markers: readonly PlacedMarker[];
  selectedId?: string;
  snapshot: LiveSnapshot | null;
  now: Date;
  lang: Lang;
  inert: boolean;
  onSelect: (spot: CityPin) => void;
}) {
  const t = winterCopy(lang);
  return (
    <div ref={markerRoot} className="ca-place-markers" inert={inert || undefined}>
      {markers.map(({ spot }) =>
        spot.shelter ? (
          <button
            key={spot.id}
            type="button"
            className={"ca-shelter-tag is-" + fullness(spot.shelter) + (spot.id === selectedId ? " is-current" : "")}
            onClick={() => onSelect(spot)}
            hidden
          >
            <BedDouble size={16} aria-hidden />
            <span>
              <strong>{spot.name}</strong>
              <small>
                {spot.shelter.lastNight
                  ? t.city.bedsShort(spot.shelter.lastNight.used, spot.shelter.capacity)
                  : t.section[spot.shelter.section]}
              </small>
            </span>
          </button>
        ) : (
          <button key={spot.id} type="button" className="ca-shelter-tag ca-place-tag" aria-label={spot.name} onClick={() => onSelect(spot)} hidden>
            <PlaceIcon spot={spot} />
            <span>
              <strong>{spot.name}</strong>
              <PlaceReading spot={spot} snapshot={snapshot} now={now} lang={lang} />
            </span>
          </button>
        ),
      )}
    </div>
  );
}
