"use client";

import { Component, useEffect, useState, type ReactNode } from "react";
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import type { GeoStore } from "@/store/geo-scene";
import { loadGeoAssets, type GeoAssets } from "./assets";
import type { GeoCityView } from "./city";
import { GeoProvider } from "./context";
import { GeoScene, type GeoQuality } from "./GeoScene";

function detectQuality(): GeoQuality {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 720;
  // 8 GB-class laptops (MacBook Air M1) get the desktop profile; phones get fewer vehicles.
  return coarse || small ? { mobile: true, traffic: 900 } : { mobile: false, traffic: 2600 };
}

class SceneErrorBoundary extends Component<{ children: ReactNode; fallbackText: string }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  render() {
    if (this.state.error) return <Unavailable text={this.props.fallbackText} detail={this.state.error} />;
    return this.props.children;
  }
}

function Unavailable({ text, detail }: { text: string; detail: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center p-6">
      <div className="aq-panel max-w-sm p-5 text-sm">
        <p className="aq-eyebrow mb-2">3D view unavailable</p>
        <p className="text-[var(--ink)]">{text}</p>
        <p className="mt-2 text-[11px] text-[var(--muted)]">{detail}</p>
      </div>
    </div>
  );
}

export interface GeoCanvasProps {
  city: GeoCityView;
  store: GeoStore;
  /** Shown when the 3D view cannot render; the rest of the page must still work. */
  fallbackText: string;
  /** Called once the city's assets are in (e.g. to index zones and landmarks for search). */
  onIndex?: (assets: GeoAssets) => void;
}

export default function GeoCanvas({ city, store, fallbackText, onIndex }: GeoCanvasProps) {
  const [quality] = useState(detectQuality);
  const [assets, setAssets] = useState<GeoAssets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(() => document.hidden);
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, quality.mobile ? 1.5 : 1.75));

  useEffect(() => {
    let alive = true;
    loadGeoAssets({ base: city.base, smallGround: city.smallGround && quality.mobile, gzipBinaries: city.gzipBinaries, onProgress: (p) => store.getState().setAssets(p) })
      .then((a) => alive && setAssets(a))
      .catch((e: unknown) => {
        if (!alive) return;
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        store.getState().setAssets({ error: message });
      });
    return () => {
      alive = false;
    };
  }, [city, store, quality.mobile]);

  // Nothing renders in a hidden tab.
  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    onVis();
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  if (error) return <Unavailable text={fallbackText} detail={`Geography assets failed to load: ${error}`} />;
  if (!assets) return null;

  return (
    <SceneErrorBoundary fallbackText={fallbackText}>
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={dpr}
        frameloop={hidden ? "never" : city.frameloop}
        gl={{ antialias: true, powerPreference: "high-performance", alpha: true }}
        camera={{ fov: 32, near: 1, far: 30000, position: [0, 4000, 3000] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NeutralToneMapping;
          gl.toneMappingExposure = 1.0;
          gl.setClearColor(0x000000, 0);
        }}
        style={{ touchAction: "none" }}
      >
        <PerformanceMonitor
          onDecline={() => setDpr((d) => Math.max(1, d - 0.25))}
          onIncline={() => setDpr((d) => Math.min(quality.mobile ? 1.5 : 1.75, d + 0.25, window.devicePixelRatio || 1))}
        />
        <GeoProvider city={city} store={store}>
          <GeoScene assets={assets} quality={quality} onIndex={onIndex} />
        </GeoProvider>
      </Canvas>
    </SceneErrorBoundary>
  );
}
