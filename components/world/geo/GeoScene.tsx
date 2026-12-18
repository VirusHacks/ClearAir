"use client";

import { JourneyScene } from "../journey/JourneyScene";
import { useJourney } from "@/store/journey";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import type { GeoAssets } from "./assets";
import { Clouds, Lighting, Rain, Wind } from "./Atmosphere";
import { Buildings } from "./Buildings";
import { Interaction, LabelProjector, GeoCamera } from "./Controls";
import { cameraState } from "./camera-state";
import { useGeoCity, useGeoStore } from "./context";
import { groundY } from "./geo";
import { setAnchors } from "./labels";
import { Land } from "./Land";
import { Landmarks } from "./Landmarks";
import { Life } from "./Life";
import { FireMarkers, MetroStations, SelectionRing, StationPins } from "./Markers";
import { Networks } from "./Networks";
import { Fog } from "./Fog";
import { Smog } from "./Smog";
import { Trip } from "./Trip";
import { PilotBoundary } from "./PilotBoundary";
import { bindAssets, shared, writeZoneData } from "./shaders";

export interface GeoQuality {
  mobile: boolean;
  traffic: number;
}

/** Keeps the heatmap texture and label anchors in step with the store (cities with air zones). */
function DataBridge({ assets, onIndex }: { assets: GeoAssets; onIndex?: (assets: GeoAssets) => void }) {
  const store = useGeoStore();
  const { toWorld } = useGeoCity();
  const zones = store((s) => s.zones);
  const metric = store((s) => s.metric);
  const selection = store((s) => s.selection);
  const hover = store((s) => s.hoverZone);
  const layers = store((s) => s.layers);
  const live = store((s) => s.live);
  const order = useMemo(() => assets.zones.zones.map((z) => z.id), [assets]);

  useEffect(() => {
    onIndex?.(assets);
  }, [assets, onIndex]);

  useEffect(() => {
    writeZoneData(order, zones, metric, selection?.kind === "zone" ? selection.id : null, hover);
  }, [order, zones, metric, selection, hover]);

  useEffect(() => {
    shared.uBounds.value = layers.boundaries ? 1 : 0;
  }, [layers.boundaries]);

  // The air-quality wash is strongest at city scale and thins at street level,
  // so parks, roads and land use stay readable up close.
  useFrame(() => {
    const d = cameraState.distance;
    const k = Math.min(1, Math.max(0, (d - 120) / 1400));
    const target = layers.heatmap ? 0.28 + 0.34 * k * k * (3 - 2 * k) : 0;
    shared.uHeat.value += (target - shared.uHeat.value) * 0.15;
  });

  useEffect(() => {
    setAnchors(
      "zone",
      layers.labels
        ? assets.zones.zones.map((z) => ({ id: z.id, kind: "zone" as const, x: z.anchor[0], y: z.labelY + 1, z: z.anchor[1], priority: 10 + z.areaKm2, minDist: 60, maxDist: 4800 }))
        : [],
    );
    setAnchors(
      "landmark",
      layers.labels
        ? assets.landmarks.landmarks.map((l) => ({ id: l.id, kind: "landmark" as const, x: l.at[0], y: l.y + 6, z: l.at[1], priority: 100, minDist: 20, maxDist: 1600 }))
        : [],
    );
  }, [assets, layers.labels]);

  useEffect(() => {
    const stations = layers.stations && live ? live.stations : [];
    setAnchors(
      "station",
      stations.map((s) => {
        const [x, z] = toWorld(s.lat, s.lon);
        return { id: s.id, kind: "station" as const, x, y: groundY(assets.terrain, x, z) + 6, z, priority: 60, minDist: 20, maxDist: 2600 };
      }),
    );
  }, [assets, live, layers.stations, toWorld]);
  return null;
}

function Clock() {
  useFrame(({ clock }) => {
    shared.uTime.value = clock.elapsedTime;
  });
  return null;
}

/** No air zones: the ground shows land cover only. */
function NoZones() {
  useEffect(() => {
    shared.uHeat.value = 0;
    shared.uBounds.value = 0;
  }, []);
  return null;
}

export function GeoScene({ assets, quality, onIndex }: { assets: GeoAssets; quality: GeoQuality; onIndex?: (assets: GeoAssets) => void }) {
  const city = useGeoCity();
  const store = useGeoStore();
  bindAssets(assets, city);
  const f = city.features;
  const track = useJourney((s) => f.air ? s.track : null);
  const layers = store((s) => s.layers);
  const weather = store((s) => (s.mode === "live" ? (s.live?.weather ?? null) : null));
  const avgAqi = store((s) => s.kpis.avgAqi);
  return (
    <>
      <Clock />
      {f.airZones ? <DataBridge assets={assets} onIndex={onIndex} /> : <NoZones />}
      {!track && <Lighting hazeAqi={f.airZones ? avgAqi : null} distanceFog={!f.air} />}
      {track ? <JourneyScene assets={assets} track={track} /> : <>
        <GeoCamera assets={assets} />
        <Interaction assets={assets} />
        <LabelProjector />
      </>}
      <Land assets={assets} />
      <Networks assets={assets} />
      <Buildings assets={assets} />
      {!track && f.metroStations && <MetroStations assets={assets} />}
      {f.landmarks && <Landmarks assets={assets} />}
      {f.life && <Life assets={assets} trafficCount={quality.traffic} />}
      {f.airZones && layers.stations && <StationPins assets={assets} />}
      {f.airZones && layers.fires && <FireMarkers assets={assets} />}
      <SelectionRing assets={assets} />
      {!track && f.air && (
        <>
          <PilotBoundary assets={assets} />
          <Trip assets={assets} />
          <Smog assets={assets} />
          <Fog assets={assets} />
        </>
      )}
      {f.airZones && layers.wind && weather && <Wind windFrom={weather.windFrom} speed={weather.windSpeed} />}
      {f.weather && layers.weather && weather && (weather.precipitation ?? 0) > 0.05 && <Rain intensity={weather.precipitation ?? 0} />}
      {f.weather && layers.weather && <Clouds assets={assets} cover={weather?.cloudCover ?? 25} />}
    </>
  );
}
