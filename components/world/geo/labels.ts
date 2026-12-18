/**
 * Screen positions of 3D-anchored labels, computed in the render loop and
 * applied to plain DOM elements (e.g. components/mumbai/MumbaiLabels.tsx) without
 * React re-renders.
 */
export type LabelKind = "zone" | "landmark" | "station" | "region" | "pin";

export interface LabelAnchor {
  id: string;
  kind: LabelKind;
  x: number;
  y: number;
  z: number;
  /** Higher wins when labels overlap. */
  priority: number;
  /** Camera distances between which the label may show. */
  minDist: number;
  maxDist: number;
}

export interface LabelScreen {
  x: number;
  y: number;
  visible: boolean;
}

export const labelBus = {
  anchors: new Map<string, LabelAnchor>(),
  screen: new Map<string, LabelScreen>(),
  frame: 0,
  listeners: new Set<() => void>(),
};

export function setAnchors(kind: LabelKind, anchors: LabelAnchor[]) {
  for (const [id, a] of labelBus.anchors) if (a.kind === kind) {
    labelBus.anchors.delete(id);
    labelBus.screen.delete(id);
  }
  for (const a of anchors) labelBus.anchors.set(`${kind}:${a.id}`, a);
}

/** Delhi labels sit below the pin. Clamp their actual box before checking collisions. */
export function placeTripLabel(x: number, y: number, kind: LabelKind, screenWidth: number, screenHeight: number, bottomInset = 168) {
  const station = kind === "station";
  const width = station ? 120 : 48;
  const height = station ? 44 : 26;
  const top = Math.round(y) + 6;
  if (x < 0 || x > screenWidth || y < 0 || y > screenHeight) return null;
  if (station && (top < 190 || top + height > screenHeight - bottomInset)) return null;
  return { left: Math.max(6, Math.min(screenWidth - width - 6, Math.round(x - width / 2))), top, width, height };
}
