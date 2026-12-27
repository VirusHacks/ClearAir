import type { Quality } from "./types";

export type QualityProfile = {
  level: Quality;
  maxDpr: number;
  shadowSize: number;
  post: boolean;
  msaaSamples: number;
  maxMovers: number;
  maxWalkers: number;
  maxMist: number;
  maxSpecks: number;
  maxPrecip: number;
  maxStreaks: number;
};

export const QUALITY_PROFILES: Record<Quality, QualityProfile> = {
  high: {
    level: "high",
    maxDpr: 1.65,
    shadowSize: 2048,
    post: true,
    msaaSamples: 4,
    maxMovers: 420,
    maxWalkers: 260,
    maxMist: 48,
    maxSpecks: 1500,
    maxPrecip: 6000,
    maxStreaks: 140,
  },
  medium: {
    level: "medium",
    maxDpr: 1.35,
    shadowSize: 1024,
    post: false,
    msaaSamples: 0,
    maxMovers: 260,
    maxWalkers: 150,
    maxMist: 32,
    maxSpecks: 900,
    maxPrecip: 3600,
    maxStreaks: 90,
  },
  low: {
    level: "low",
    maxDpr: 1.0,
    shadowSize: 512,
    post: false,
    msaaSamples: 0,
    maxMovers: 140,
    maxWalkers: 80,
    maxMist: 18,
    maxSpecks: 450,
    maxPrecip: 1800,
    maxStreaks: 50,
  },
};

export type DeviceHints = {
  mobile: boolean;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  saveData?: boolean;
};

/**
 * Picks a starting quality level from device hints, respecting any explicit
 * development override.
 */
export function chooseInitialQuality(hints: DeviceHints, override?: Quality): Quality {
  if (override) return override;
  if (hints.saveData) return "low";
  if ((hints.deviceMemory !== undefined && hints.deviceMemory <= 2) || (hints.hardwareConcurrency !== undefined && hints.hardwareConcurrency <= 2)) {
    return "low";
  }
  if (hints.mobile) {
    if ((hints.deviceMemory !== undefined && hints.deviceMemory <= 4) || (hints.hardwareConcurrency !== undefined && hints.hardwareConcurrency <= 4)) {
      return "low";
    }
    return "medium";
  }
  if (hints.hardwareConcurrency !== undefined && hints.hardwareConcurrency <= 4) return "medium";
  return "high";
}

export function readDeviceHints(): DeviceHints {
  if (typeof window === "undefined") return { mobile: false };
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const mobile = window.matchMedia("(pointer: coarse)").matches || Math.min(window.innerWidth, window.innerHeight) < 720;
  return {
    mobile,
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    saveData: nav.connection?.saveData,
  };
}

/**
 * Steps quality down if frames remain consistently slow, and never steps back
 * up during a visit.
 */
export class QualityMonitor {
  private level: Quality;
  private slowFrames = 0;
  private readonly thresholdMs: number;
  private readonly windowFrames: number;

  constructor(initial: Quality, thresholdMs = 45, windowFrames = 30) {
    this.level = initial;
    this.thresholdMs = thresholdMs;
    this.windowFrames = windowFrames;
  }

  get current(): Quality {
    return this.level;
  }

  record(frameMs: number): Quality | null {
    if (this.level === "low" || !Number.isFinite(frameMs) || frameMs <= 0) return null;
    if (frameMs > this.thresholdMs) {
      this.slowFrames++;
      if (this.slowFrames >= this.windowFrames) {
        this.slowFrames = 0;
        this.level = this.level === "high" ? "medium" : "low";
        return this.level;
      }
    } else {
      this.slowFrames = Math.max(0, this.slowFrames - 1);
    }
    return null;
  }
}
