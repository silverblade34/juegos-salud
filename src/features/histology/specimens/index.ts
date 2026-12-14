import { Rng } from "@/core/rng";
import { FIELD, FIELD_RES } from "./primitives";
import type { Specimen } from "./types";
import { HEMATOLOGIA } from "./hematologia";
import { PARASITOLOGIA } from "./parasitologia";
import { UROANALISIS } from "./uroanalisis";
import { MICROBIOLOGIA } from "./microbiologia";
import { HISTOLOGIA } from "./histologia";
import { CITOLOGIA } from "./citologia";

/**
 * Biblioteca de muestras de microscopía dibujadas proceduralmente en canvas.
 * Cada muestra genera un campo grande con su objetivo principal en el centro;
 * cada semilla produce un campo distinto, así ninguna partida se repite.
 * Se comparte entre el juego Microscopio y las cartas "Identifica" del tablero.
 */

export { FIELD, FIELD_RES } from "./primitives";
export * from "./types";

export const SPECIMENS: Specimen[] = [...HEMATOLOGIA, ...PARASITOLOGIA, ...UROANALISIS, ...MICROBIOLOGIA, ...HISTOLOGIA, ...CITOLOGIA];

const BY_ID = new Map(SPECIMENS.map((s) => [s.id, s]));
export const getSpecimen = (id: string) => BY_ID.get(id)!;
export const BLOOD_CELL_IDS = ["eritrocito", "plaqueta", "neutrofilo", "eosinofilo", "basofilo", "linfocito", "monocito", "drepanocito", "esferocito"];

/* -------------------------------------------------------- caché de campos */

const cache = new Map<string, HTMLCanvasElement>();

export function renderField(id: string, seed: number): HTMLCanvasElement {
  const key = `${id}:${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FIELD * FIELD_RES;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(FIELD_RES, FIELD_RES);
  getSpecimen(id).draw(ctx, new Rng(seed));
  // cada campo pesa ~40 MB a 2x: guardamos pocos
  if (cache.size >= 3) cache.delete(cache.keys().next().value!);
  cache.set(key, canvas);
  return canvas;
}
