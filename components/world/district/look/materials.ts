import * as T from "three";
import { applyHazeToMaterial, type HazeUniforms } from "./haze";

/**
 * Material factories for the district scene.
 * All surfaces use MeshStandardMaterial with sensible matte/semi-matte starting
 * PBR values and the shared atmospheric haze shader attached.
 */
export type MaterialLibrary = ReturnType<typeof createMaterials>;

export function createMaterials(haze: HazeUniforms) {
  const withHaze = <M extends T.Material>(m: M) => applyHazeToMaterial(m, haze);

  return {
    // LOOK: building facade roughness, metalness, and night window emission
    facade(opts: { map: T.Texture; emissiveMap?: T.Texture; night: boolean }) {
      return withHaze(
        new T.MeshStandardMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          roughness: 0.88,
          metalness: 0.04,
          map: opts.map,
          ...(opts.night && opts.emissiveMap
            ? { emissive: 0xffffff, emissiveMap: opts.emissiveMap, emissiveIntensity: 1.45 }
            : {}),
        }),
      );
    },

    // LOOK: India Gate sandstone
    stone(opts: { map: T.Texture; emissive: T.ColorRepresentation; emissiveIntensity: number }) {
      return withHaze(new T.MeshStandardMaterial({ ...opts, vertexColors: true, roughness: 0.9, metalness: 0 }));
    },

    // LOOK: concrete/plaster roof surface roughness
    roof(opts: { vertexColors?: boolean; color?: T.ColorRepresentation; side?: T.Side } = {}) {
      return withHaze(
        new T.MeshStandardMaterial({
          vertexColors: opts.vertexColors ?? true,
          ...(opts.color !== undefined ? { color: opts.color } : {}),
          side: opts.side ?? T.DoubleSide,
          roughness: 0.94,
          metalness: 0.02,
        }),
      );
    },

    // LOOK: street and park ground plane roughness
    ground(opts: { map?: T.Texture; emissiveMap?: T.Texture; color?: T.ColorRepresentation; transparent?: boolean; opacity?: number; depthWrite?: boolean } = {}) {
      return withHaze(
        new T.MeshStandardMaterial({
          map: opts.map,
          ...(opts.emissiveMap ? { emissive: 0xffffff, emissiveMap: opts.emissiveMap, emissiveIntensity: 0.9 } : {}),
          ...(opts.color !== undefined ? { color: opts.color } : {}),
          roughness: 0.96,
          metalness: 0.0,
          transparent: opts.transparent ?? false,
          opacity: opts.opacity ?? 1,
          depthWrite: opts.depthWrite ?? true,
        }),
      );
    },

    // LOOK: tree crowns and trunks matte winter foliage
    foliage(opts: { color?: T.ColorRepresentation; flatShading?: boolean; vertexColors?: boolean } = {}) {
      return withHaze(
        new T.MeshStandardMaterial({
          ...(opts.color !== undefined ? { color: opts.color } : {}),
          vertexColors: opts.vertexColors ?? false,
          flatShading: opts.flatShading ?? true,
          roughness: 0.9,
          metalness: 0.0,
        }),
      );
    },

    // LOOK: vehicle painted body and dark trim/tyre PBR settings
    vehicle(opts: { vertexColors?: boolean; color?: T.ColorRepresentation; roughness?: number; metalness?: number } = {}) {
      return withHaze(
        new T.MeshStandardMaterial({
          vertexColors: opts.vertexColors ?? true,
          ...(opts.color !== undefined ? { color: opts.color } : {}),
          roughness: opts.roughness ?? 0.45,
          metalness: opts.metalness ?? 0.18,
        }),
      );
    },

    // LOOK: winter pedestrian clothing and skin
    person(opts: { vertexColors?: boolean; color?: T.ColorRepresentation } = {}) {
      return withHaze(
        new T.MeshStandardMaterial({
          vertexColors: opts.vertexColors ?? true,
          ...(opts.color !== undefined ? { color: opts.color } : {}),
          roughness: 0.86,
          metalness: 0.02,
        }),
      );
    },

    // LOOK: shelter tents, awnings, and cart umbrellas
    fabric(opts: { color?: T.ColorRepresentation; vertexColors?: boolean; flatShading?: boolean } = {}) {
      return withHaze(
        new T.MeshStandardMaterial({
          ...(opts.color !== undefined ? { color: opts.color } : {}),
          vertexColors: opts.vertexColors ?? false,
          flatShading: opts.flatShading ?? false,
          roughness: 0.92,
          metalness: 0.0,
        }),
      );
    },

    // LOOK: street lamp bulbs, headlights, taillights, and shelter beacons (checked under ACES tone mapping)
    lamp(opts: { color?: T.ColorRepresentation; vertexColors?: boolean; emissive?: T.ColorRepresentation; emissiveIntensity?: number; map?: T.Texture; side?: T.Side; transparent?: boolean; opacity?: number; blending?: T.Blending; depthWrite?: boolean; alphaMap?: T.Texture; hazed?: boolean } = {}) {
      if (opts.emissive !== undefined) {
        const mat = new T.MeshStandardMaterial({
          ...(opts.color !== undefined ? { color: opts.color } : {}),
          emissive: opts.emissive,
          emissiveIntensity: opts.emissiveIntensity ?? 1.0,
          roughness: 0.6,
          metalness: 0.0,
        });
        return opts.hazed === false ? mat : withHaze(mat);
      }
      const mat = new T.MeshBasicMaterial({
        ...(opts.color !== undefined ? { color: opts.color } : {}),
        vertexColors: opts.vertexColors ?? false,
        map: opts.map,
        alphaMap: opts.alphaMap,
        side: opts.side ?? T.FrontSide,
        transparent: opts.transparent ?? false,
        opacity: opts.opacity ?? 1,
        blending: opts.blending ?? T.NormalBlending,
        depthWrite: opts.depthWrite ?? true,
        toneMapped: false,
      });
      return opts.hazed ? withHaze(mat) : mat;
    },
  };
}
