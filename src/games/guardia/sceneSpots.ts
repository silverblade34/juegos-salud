import type { Region } from "./cases";
import type { SpotId } from "./signs";

/**
 * Anatomía de la escena. La camilla va a lo largo de X (cabeza en -X), el paciente
 * mira hacia +Y; su lado derecho queda en +Z (hacia la cámara) y el izquierdo en -Z.
 */
export type V3 = [number, number, number];

export const MY = 0.74; // superficie del colchón
export const HEAD: V3 = [-0.86, 0.915, 0];
export const HEAD_R = 0.105;
export const SHOULDER: V3 = [-0.6, 0.8, 0.255]; // z se multiplica por el lado
export const HIP: V3 = [0.18, 0.81, 0.1];

/** Puntos donde se ubica cada signo (coordenadas de mundo) */
export const SPOTS: Record<SpotId, V3> = {
  eyes: [HEAD[0] - 0.01, 1.02, 0],
  mouth: [HEAD[0] + 0.068, 0.995, 0],
  nose: [HEAD[0] + 0.035, 1.03, 0],
  face: [HEAD[0] + 0.01, 1.025, 0],
  neck: [-0.735, 0.92, 0],
  heart: [-0.43, 0.965, -0.06],
  lungs: [-0.47, 0.965, 0],
  lungL: [-0.47, 0.965, -0.09],
  lungR: [-0.38, 0.96, 0.09],
  abdomen: [-0.08, 0.94, 0],
  fossaR: [0.08, 0.92, 0.08],
  uterus: [-0.08, 0.98, 0],
  perineum: [0.27, 0.77, 0],
  flank: [-0.14, 0.84, 0.21],
  elbowR: [SHOULDER[0] + 0.29, 0.84, SHOULDER[2]],
  wrist: [SHOULDER[0] + 0.54, 0.832, SHOULDER[2]],
  hand: [SHOULDER[0] + 0.64, 0.82, SHOULDER[2]],
  armR: [SHOULDER[0] + 0.3, 0.85, SHOULDER[2]],
  ivSite: [SHOULDER[0] + 0.4, 0.836, SHOULDER[2]],
  knees: [HIP[0] + 0.3, 0.875, 0],
  legs: [HIP[0] + 0.48, 0.85, 0],
  knee: [HIP[0] + 0.3, 0.885, HIP[2]],
  urineBag: [0.55, 0.45, 0.47]
};

/** Desde dónde mira la cámara cada zona (desplazamiento desde el punto) */
const VIEW: Partial<Record<SpotId, V3>> = {
  eyes: [0.07, 0.26, 0.15],
  nose: [0.08, 0.26, 0.16],
  mouth: [0.12, 0.26, 0.18],
  face: [0.1, 0.28, 0.2],
  neck: [0.08, 0.22, 0.24],
  heart: [0.18, 0.5, 0.42],
  lungs: [0.2, 0.55, 0.45],
  lungL: [0.2, 0.55, 0.45],
  lungR: [0.2, 0.5, 0.45],
  abdomen: [0.22, 0.45, 0.45],
  fossaR: [0.22, 0.42, 0.42],
  uterus: [0.22, 0.48, 0.48],
  perineum: [0.4, 0.38, 0.38],
  flank: [0.1, 0.18, 0.45],
  elbowR: [0.08, 0.26, 0.26],
  wrist: [0.1, 0.25, 0.27],
  hand: [0.1, 0.24, 0.26],
  armR: [0.35, 0.5, 0.75],
  ivSite: [0.08, 0.25, 0.26],
  knees: [0.25, 0.42, 0.5],
  legs: [0.3, 0.5, 0.6],
  knee: [0.2, 0.25, 0.45],
  urineBag: [0.18, 0.12, 0.5]
};

export function viewOf(spot: SpotId): { pos: V3; target: V3 } {
  const t = SPOTS[spot];
  const o = VIEW[spot] ?? [0.25, 0.45, 0.5];
  return { pos: [t[0] + o[0], t[1] + o[1], t[2] + o[2]], target: t };
}

export const HOME = { pos: [1.75, 2.2, 2.7] as V3, target: [-0.15, 0.85, 0] as V3 };

/** Zonas tocables de cada región */
export const REGION_BOX: Record<Region, { pos: V3; size: V3 }> = {
  cabeza: { pos: [HEAD[0] - 0.02, HEAD[1], 0], size: [0.32, 0.28, 0.3] },
  torax: { pos: [-0.45, 0.86, 0], size: [0.42, 0.26, 0.48] },
  abdomen: { pos: [-0.05, 0.85, 0], size: [0.36, 0.26, 0.44] },
  extremidades: { pos: [0.6, 0.82, 0], size: [0.85, 0.22, 0.62] }
};

/** Punto de cada región para marcar acciones */
export const REGION_SPOT: Record<Region, V3> = {
  cabeza: [HEAD[0], 1.03, 0],
  torax: [-0.45, 0.97, 0],
  abdomen: [-0.06, 0.95, 0],
  extremidades: [0.6, 0.9, 0.1]
};
