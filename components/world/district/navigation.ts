import { Plane, Raycaster, Vector2, Vector3, type PerspectiveCamera } from "three";

const ground = new Plane(new Vector3(0, 1, 0), 0);

/** Compensate for the extra air between a high camera and the street below. */
export function viewFog(distance: number, weatherFar: number, night: boolean) {
  return {
    near: Math.max(distance - 32, Math.min(weatherFar * 0.52, night ? 165 : 180)),
    far: Math.max(distance + 105, weatherFar + Math.max(0, distance - 180) * 0.32),
  };
}

/** Pointer coordinates in normalized device space. Sky has no ground destination. */
export function groundPoint(camera: PerspectiveCamera, x: number, y: number) {
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(x, y), camera);
  return ray.ray.intersectPlane(ground, new Vector3());
}

/** Scale both ends of the view around the cursor, including at either zoom limit. */
export function zoomPose(position: Vector3, target: Vector3, anchor: Vector3, factor: number, min: number, max: number) {
  const distance = position.distanceTo(target);
  const scale = Math.max(min, Math.min(max, distance * factor)) / distance;
  const scaled = (v: Vector3) => anchor.clone().lerp(v, scale);
  return { position: scaled(position), target: scaled(target) };
}

/** A pointer which shared a gesture with another finger can never become a tap. */
export function tapTracker() {
  let start: { id: number; x: number; y: number } | undefined;
  function move(id: number, x: number, y: number) {
    if (start && (start.id !== id || Math.hypot(x - start.x, y - start.y) > 6)) start = undefined;
  }
  return {
    down(id: number, x: number, y: number) {
      start = start ? undefined : { id, x, y };
    },
    move,
    cancel() { start = undefined; },
    up(id: number, x: number, y: number) {
      move(id, x, y);
      const tapped = start?.id === id;
      start = undefined;
      return tapped;
    },
  };
}
