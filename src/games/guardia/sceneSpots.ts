import type { Region } from "./cases";
import type { SpotId } from "./signs";

/**
 * Anatomía de la escena. La camilla va a lo largo de X (cabeza en -X), el paciente
 * mira hacia +Y; su lado derecho queda en +Z (hacia la cámara) y el izquierdo en -Z.
 */
export type V3 = [number, number, number];

export const MY = 0.74; // superficie del colchón
// Medidas tomadas del paciente realista acostado (ver RealPatient y /dev/paciente)
export const HEAD: V3 = [-0.87, 0.915, 0];
export const HEAD_R = 0.105;
export const SHOULDER: V3 = [-0.63, 0.795, 0.21]; // z se multiplica por el lado
export const HIP: V3 = [-0.104, 0.845, 0.1];

/** Puntos donde se ubica cada signo (coordenadas de mundo) */
export const SPOTS: Record<SpotId, V3> = {
  eyes: [-0.856, 0.99, 0],
  mouth: [-0.787, 0.998, 0],
  nose: [-0.82, 1.02, 0],
  face: [-0.84, 1.0, 0],
  neck: [-0.725, 0.895, 0],
  heart: [-0.5, 0.96, -0.05],
  lungs: [-0.52, 0.955, 0],
  lungL: [-0.52, 0.95, -0.09],
  lungR: [-0.45, 0.95, 0.09],
  abdomen: [-0.25, 0.935, 0],
  fossaR: [-0.2, 0.93, 0.075],
  uterus: [-0.25, 0.975, 0],
  perineum: [0.0, 0.8, 0],
  flank: [-0.3, 0.84, 0.17],
  elbowR: [-0.36, 0.815, 0.235],
  wrist: [-0.11, 0.8, 0.245],
  hand: [-0.04, 0.79, 0.25],
  armR: [-0.42, 0.82, 0.23],
  ivSite: [-0.26, 0.81, 0.24],
  knees: [0.287, 0.93, 0],
  legs: [0.48, 0.9, 0],
  knee: [0.287, 0.935, 0.106],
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

/**
 * Puntos medidos sobre el avatar cargado (cada paciente tiene otras proporciones).
 * Los fija el paciente al cargar; si falta alguno se usa el de SPOTS.
 */
const live: Partial<Record<SpotId, V3>> = {};
export function setLiveSpots(p: Partial<Record<SpotId, V3 | null | undefined>>) {
  for (const k of Object.keys(live) as SpotId[]) delete live[k];
  for (const [k, v] of Object.entries(p) as [SpotId, V3 | null | undefined][]) if (v) live[k] = v;
}
export const spotOf = (spot: SpotId): V3 => live[spot] ?? SPOTS[spot];

export function viewOf(spot: SpotId): { pos: V3; target: V3 } {
  const t = spotOf(spot);
  const o = VIEW[spot] ?? [0.25, 0.45, 0.5];
  return { pos: [t[0] + o[0], t[1] + o[1], t[2] + o[2]], target: t };
}

export const HOME = { pos: [1.75, 2.2, 2.7] as V3, target: [-0.2, 0.85, 0] as V3 };

/** Zonas tocables de cada región */
export const REGION_BOX: Record<Region, { pos: V3; size: V3 }> = {
  cabeza: { pos: [HEAD[0] - 0.02, HEAD[1], 0], size: [0.32, 0.28, 0.3] },
  torax: { pos: [-0.5, 0.86, 0], size: [0.36, 0.26, 0.48] },
  abdomen: { pos: [-0.17, 0.85, 0], size: [0.3, 0.26, 0.44] },
  extremidades: { pos: [0.4, 0.84, 0], size: [0.85, 0.26, 0.62] }
};

/** Punto de cada región para marcar acciones */
export const REGION_SPOT: Record<Region, V3> = {
  cabeza: [HEAD[0], 1.03, 0],
  torax: [-0.5, 0.97, 0],
  abdomen: [-0.2, 0.95, 0],
  extremidades: [0.45, 0.95, 0.1]
};
