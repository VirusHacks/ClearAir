import type { PerspectiveCamera, Scene } from "three";
import type { WeatherKind } from "../weather";

export type Air = {
  /** 0 to 1, from PM2.5. Null when there is no fresh nearby reading. */
  smog: number | null;
  /** 0 to 1, from forecast visibility. Null when there is no forecast. */
  fog: number | null;
};

export type Conditions = { night: boolean; air: Air; weather: WeatherKind };
export type Quality = "high" | "medium" | "low";

export type Look = {
  apply(c: Conditions): void; // no scene rebuild
  resize(w: number, h: number): void;
  render(scene: Scene, camera: PerspectiveCamera): void;
  dispose(): void;
};
