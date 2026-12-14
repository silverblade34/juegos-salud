import { Rng } from "@/core/rng";
import type { CareerId } from "@/core/content/schema";
import { BONES, CAREER_REGIONS, SKULL_PARTS, getBone, type BoneDef, type Landmark, type Level, type RegionId, type View } from "./bones";
import { isDue, type CardState } from "./srs";

/**
 * Tarjetas de Osteo Cards. Cada tarjeta es un hecho que se aprende y se repasa por separado:
 * - tap:   «Toca el trocánter mayor» sobre el hueso 3D
 * - name:  un marcador sobre el hueso, «¿qué es?» con 4 alternativas
 * - bone:  hueso aislado, «¿qué hueso es?»
 * - skull: un hueso resaltado dentro del cráneo, «¿cuál es?» o «Toca el esfenoides»
 * - side:  hueso par en posición anatómica, «¿derecho o izquierdo?»
 */

export type CardKind = "tap" | "name" | "bone" | "skull" | "skulltap" | "side";

export interface Card {
  id: string;
  kind: CardKind;
  boneId: string;
  region: RegionId;
  level: Level;
  /** Accidente (tap/name) o malla del cráneo (skull) */
  target?: string;
  view: View;
}

const sortKey = (c: Card) => c.level * 1000 + BONES.findIndex((b) => b.id === c.boneId);

export const ALL_CARDS: Card[] = (() => {
  const cards: Card[] = [];
  for (const b of BONES) {
    if (b.id !== "craneo") cards.push({ id: `bone:${b.id}`, kind: "bone", boneId: b.id, region: b.region, level: b.level, view: b.view });
    for (const l of b.landmarks) {
      if (!l.pos) continue;
      cards.push({ id: `name:${b.id}:${l.id}`, kind: "name", boneId: b.id, region: b.region, level: l.level, target: l.id, view: l.view });
      cards.push({ id: `tap:${b.id}:${l.id}`, kind: "tap", boneId: b.id, region: b.region, level: Math.min(3, l.level + 1) as Level, target: l.id, view: b.view });
    }
    if (b.paired && b.region !== "torax") cards.push({ id: `side:${b.id}`, kind: "side", boneId: b.id, region: b.region, level: Math.max(2, b.level) as Level, view: "ant" });
  }
  // en el cráneo los pares (nasal, maxilar...) comparten nombre: una tarjeta por nombre
  const seen = new Set<string>();
  for (const p of SKULL_PARTS) {
    if (seen.has(p.name)) continue;
    seen.add(p.name);
    cards.push({ id: `skull:${p.mesh}`, kind: "skull", boneId: "craneo", region: "craneo", level: p.level, target: p.mesh, view: p.view });
    cards.push({ id: `skulltap:${p.mesh}`, kind: "skulltap", boneId: "craneo", region: "craneo", level: Math.min(3, p.level + 1) as Level, target: p.mesh, view: "ant" });
  }
  return cards.sort((a, b) => sortKey(a) - sortKey(b));
})();

export const CARD_BY_ID = new Map(ALL_CARDS.map((c) => [c.id, c]));

export interface DeckFilter {
  career: CareerId | null;
  region: RegionId | null;
  level: 0 | Level;
}

export function cardPool(f: DeckFilter): Card[] {
  const regions = f.career ? CAREER_REGIONS[f.career] : null;
  return ALL_CARDS.filter((c) => (!regions || regions.includes(c.region)) && (!f.region || c.region === f.region) && (!f.level || c.level <= f.level));
}

export const landmarkOf = (c: Card): Landmark | undefined => getBone(c.boneId)?.landmarks.find((l) => l.id === c.target);
export const skullPartOf = (c: Card) => SKULL_PARTS.find((p) => p.mesh === c.target);

/** Repaso del día: primero lo vencido (lo más atrasado antes), luego tarjetas nuevas en orden de dificultad */
export function buildReview(pool: Card[], states: Record<string, CardState>, now: number, rng: Rng, opts = { max: 20, newLimit: 8 }): Card[] {
  const due = pool.filter((c) => isDue(states[c.id], now)).sort((a, b) => states[a.id].due - states[b.id].due);
  const fresh = pool.filter((c) => !states[c.id]);
  // las nuevas se introducen hueso por hueso para que tengan contexto
  const firstBone = fresh[0]?.boneId;
  const nextNew = [...fresh.filter((c) => c.boneId === firstBone && c.level === fresh[0].level), ...fresh].filter((c, i, a) => a.indexOf(c) === i);
  const picked = [...due.slice(0, opts.max), ...nextNew.slice(0, Math.max(0, Math.min(opts.newLimit, opts.max - due.length)))];
  // mezcla suave: conserva la prioridad pero evita dos tarjetas iguales seguidas
  return interleave(picked, rng);
}

/** Práctica libre: muestra al azar con más peso para lo que más cuesta */
export function buildPractice(pool: Card[], states: Record<string, CardState>, n: number, rng: Rng): Card[] {
  const weighted = pool.map((c) => {
    const s = states[c.id];
    const w = !s ? 1 : 1 + s.lapses * 0.8 + (s.ivl < 3 ? 1 : 0) + (2.8 - s.ease);
    return { c, k: Math.pow(rng.next(), 1 / w) };
  });
  return interleave(weighted.sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.c), rng);
}

function interleave(cards: Card[], rng: Rng): Card[] {
  const out: Card[] = [];
  const rest = [...cards];
  while (rest.length) {
    const prev = out[out.length - 1];
    let i = rest.findIndex((c) => !prev || c.boneId !== prev.boneId || c.kind !== prev.kind);
    if (i < 0) i = 0;
    // un poco de azar entre las 3 primeras opciones válidas
    const alt = rest.slice(i, i + 3).filter((c) => !prev || c.boneId !== prev.boneId || c.kind !== prev.kind);
    const pick = alt.length ? alt[Math.floor(rng.next() * alt.length)] : rest[i];
    out.push(pick);
    rest.splice(rest.indexOf(pick), 1);
  }
  return out;
}

/** Alternativas para preguntas de opción múltiple */
export function optionsFor(card: Card, rng: Rng): { options: string[]; answer: number } {
  let right = "";
  let pool: string[] = [];
  if (card.kind === "name") {
    const bone = getBone(card.boneId)!;
    right = landmarkOf(card)!.name;
    pool = bone.landmarks.filter((l) => l.id !== card.target).map((l) => l.name);
  } else if (card.kind === "bone") {
    const bone = getBone(card.boneId)!;
    right = bone.name;
    const same = BONES.filter((b) => b.id !== bone.id && b.id !== "craneo" && b.region === bone.region).map((b) => b.name);
    const other = BONES.filter((b) => b.id !== "craneo" && b.region !== bone.region).map((b) => b.name);
    pool = [...rng.shuffle(same), ...rng.shuffle(other)].slice(0, 6);
  } else if (card.kind === "skull") {
    right = skullPartOf(card)!.name;
    pool = [...new Set(SKULL_PARTS.map((p) => p.name).filter((n) => n !== right))];
  } else if (card.kind === "side") {
    return { options: ["Derecho", "Izquierdo"], answer: -1 };
  }
  const opts = rng.shuffle([right, ...rng.shuffle(pool).slice(0, 3)]);
  return { options: opts, answer: opts.indexOf(right) };
}

/** Texto de la consigna */
export function promptFor(card: Card): string {
  const bone = getBone(card.boneId) as BoneDef;
  switch (card.kind) {
    case "tap":
      return `Toca: ${landmarkOf(card)!.name.charAt(0).toLowerCase()}${landmarkOf(card)!.name.slice(1)}`;
    case "name":
      return "¿Qué accidente óseo está marcado?";
    case "bone":
      return "¿Qué hueso es?";
    case "skull":
      return "¿Qué hueso está resaltado?";
    case "skulltap":
      return `Toca el hueso: ${skullPartOf(card)!.name}`;
    case "side":
      return `${bone.name.split(" (")[0]}: ¿de qué lado es?`;
  }
}
