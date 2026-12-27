"use client";

import { placeTitle } from "@/lib/plan/place-names";
import type { RefObject } from "react";
import { BedDouble } from "lucide-react";
import type { CityPin } from "@/lib/cold/city-places";
import type { Lang } from "@/lib/cold/copy";
import { winterCopy } from "@/lib/cold/copy";
import { PlaceIcon } from "../Journey";
import type { PlacedMarker } from "./main-action";

const fullness = (s: NonNullable<CityPin["shelter"]>) =>
  !s.lastNight ? "unknown" : s.lastNight.used >= s.capacity ? "full" : s.lastNight.used >= s.capacity * 0.85 ? "busy" : "space";

/** Labels in the scene carry a name only. The status pill gives the air reading, and a tap opens the details. */
export function SceneMarkers({
  markerRoot,
  markers,
  selectedId,
  lang,
  inert,
  onSelect,
}: {
  markerRoot: RefObject<HTMLDivElement | null>;
  markers: readonly PlacedMarker[];
  selectedId?: string;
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
              <strong>{placeTitle(spot.name, lang)}</strong>
              <small>
                {spot.shelter.lastNight
                  ? t.city.bedsShort(spot.shelter.lastNight.used, spot.shelter.capacity)
                  : t.section[spot.shelter.section]}
              </small>
            </span>
          </button>
        ) : (
          <button key={spot.id} type="button" className="ca-shelter-tag ca-place-tag" aria-label={placeTitle(spot.name, lang)} onClick={() => onSelect(spot)} hidden>
            <PlaceIcon spot={spot} />
            <strong>{placeTitle(spot.name, lang)}</strong>
          </button>
        ),
      )}
    </div>
  );
}
