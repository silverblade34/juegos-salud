import { Rng } from "@/core/rng";
import type { CareerId } from "@/core/content/schema";
import { CASES, EXPLORE_MINUTES, REGIONS, getCase, getExam, getTreatment, type Effect, type GuardiaCase, type Region, type Vitals } from "./cases";

/**
 * Motor de Guardia: una guardia de varios pacientes. Cada acción (examen, tratamiento,
 * diagnóstico) consume minutos de juego y, mientras falten tratamientos clave, el paciente
 * pierde estabilidad. Opcionalmente el reloj corre también en tiempo real (`tick`).
 *
 * Función pura (estado, acción) -> estado: en sala la ejecuta solo el anfitrión.
 * En grupo es cooperativo: los turnos rotan tras cada decisión clínica.
 */

export const MAX_MINUTES = 60;
export const DX_MINUTES = 2;

export const STABILITY_DELTA: Record<Effect, number> = { key: 16, helpful: 6, neutral: 0, harmful: -14 };

export interface GPlayer {
  id: string;
  name: string;
}

export interface PatientEvent {
  id: number;
  minute: number;
  tone: "info" | "good" | "bad" | "result";
  title: string;
  text: string;
  by?: string;
  /** Qué lo generó (`exam:ecg`, `treat:oxigeno`, `explore:torax`) para animarlo en la escena */
  ref?: string;
}

export interface PatientState {
  caseId: string;
  minutes: number;
  stability: number;
  exams: string[];
  /** Regiones del examen físico ya exploradas */
  explored: Region[];
  treatments: string[];
  /** Clave cubierta por cada tratamiento al momento de darlo (vacío si no cubrió ninguna) */
  covered: string[];
  dxOptions: string[];
  dxTried: number[];
  dxOk: boolean;
  harmful: number;
  status: "active" | "saved" | "lost";
  lostReason?: "arrest" | "time";
  events: PatientEvent[];
}

export interface PatientResult {
  caseId: string;
  status: "saved" | "lost";
  minutes: number;
  stability: number;
  score: number;
  stars: number;
}

export interface GState {
  rng: number;
  players: GPlayer[];
  /** Jugador que decide ahora (cooperativo por turnos) */
  turn: number;
  realtime: boolean;
  caseIds: string[];
  index: number;
  phase: "brief" | "active" | "debrief" | "over";
  patient: PatientState;
  results: PatientResult[];
  seq: number;
}

export type GAction =
  | { type: "start"; by: string }
  | { type: "exam"; by: string; id: string }
  | { type: "explore"; by: string; region: Region }
  | { type: "treat"; by: string; id: string }
  | { type: "diagnose"; by: string; index: number }
  | { type: "tick"; by: string }
  | { type: "next"; by: string };

export type GIntent = GAction extends infer A ? (A extends GAction ? Omit<A, "by"> : never) : never;

/* ------------------------------------------------------------- helpers */

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Claves que hay que cubrir (tratamientos `key` con el mismo `key` son alternativas) */
export const keysOf = (c: GuardiaCase) => [...new Set(Object.entries(c.treatments).flatMap(([id, t]) => (t.effect === "key" ? [t.key ?? id] : [])))];

/** Efecto real de un tratamiento en este paciente (considera exámenes requeridos) */
export function effectOf(c: GuardiaCase, treatmentId: string, examsDone: string[]): { effect: Effect; feedback: string; key?: string } {
  const t = c.treatments[treatmentId];
  if (!t) return { effect: "neutral", feedback: "No cambia la evolución del paciente: perdiste tiempo valioso." };
  if (t.requires && !examsDone.includes(t.requires)) return { effect: "harmful", feedback: t.requiresFeedback ?? "Faltaba un examen antes de este tratamiento." };
  return { effect: t.effect, feedback: t.feedback, key: t.effect === "key" ? (t.key ?? treatmentId) : undefined };
}

/** Signos vitales según la estabilidad (con una pequeña variación por minuto para que "respiren") */
export function vitalsAt(c: GuardiaCase, stability: number, minute = 0): Vitals {
  const k = 1 - clamp(stability, 0, 100) / 100;
  const j = (n: number) => Math.round(Math.sin(minute * 1.7 + n) * 1.5);
  const lerp = (g: number, b: number) => g + (b - g) * k;
  const { good, bad } = c.vitals;
  return {
    hr: Math.round(lerp(good.hr, bad.hr)) + j(1),
    sbp: Math.round(lerp(good.sbp, bad.sbp)) + j(2),
    dbp: Math.round(lerp(good.dbp, bad.dbp)) + j(3),
    rr: Math.max(2, Math.round(lerp(good.rr, bad.rr)) + Math.round(j(4) / 2)),
    spo2: clamp(Math.round(lerp(good.spo2, bad.spo2)) + Math.round(j(5) / 2), 50, 100),
    temp: Math.round(lerp(good.temp, bad.temp) * 10) / 10
  };
}

export function scoreOf(p: PatientState): { score: number; stars: number } {
  if (p.status !== "saved") return { score: 0, stars: 0 };
  const wrongDx = p.dxTried.length - 1;
  const score = Math.max(10, Math.round(50 + p.stability + Math.max(0, 40 - p.minutes) * 2 - p.harmful * 15 - wrongDx * 10));
  // 3 estrellas premian decisiones limpias: sin daño, sin diagnóstico errado y sin demora
  const stars = !p.harmful && !wrongDx && p.minutes <= 25 ? 3 : p.stability >= 40 ? 2 : 1;
  return { score, stars };
}

/** Casos para una guardia según carrera y nivel (0 = todos) */
export function pickCases(rng: Rng, opts: { career?: CareerId | null; level?: number; count: number }) {
  const byCareer = CASES.filter((c) => !opts.career || c.careers.includes(opts.career));
  const base = byCareer.length ? byCareer : CASES;
  const byLevel = opts.level ? base.filter((c) => c.level === opts.level) : base;
  const pool = byLevel.length >= opts.count ? byLevel : base;
  return rng.shuffle(pool.map((c) => c.id)).slice(0, opts.count);
}

function newPatient(rng: Rng, caseId: string): PatientState {
  const c = getCase(caseId);
  return {
    caseId,
    minutes: 0,
    stability: c.start,
    exams: [],
    explored: [],
    treatments: [],
    covered: [],
    dxOptions: rng.shuffle([c.diagnosis.correct, ...c.diagnosis.wrong]),
    dxTried: [],
    dxOk: false,
    harmful: 0,
    status: "active",
    events: []
  };
}

export function createState(opts: { seed: number; players: GPlayer[]; career?: CareerId | null; level?: number; count?: number; realtime?: boolean; caseIds?: string[] }): GState {
  const rng = new Rng(opts.seed);
  const caseIds = opts.caseIds ?? pickCases(rng, { career: opts.career, level: opts.level, count: opts.count ?? 3 });
  const patient = newPatient(rng, caseIds[0]);
  return { rng: rng.state, players: opts.players, turn: 0, realtime: opts.realtime ?? true, caseIds, index: 0, phase: "brief", patient, results: [], seq: 1 };
}

export const actorId = (s: GState) => s.players[s.turn % s.players.length]?.id;

/* --------------------------------------------------------------- reducer */

export function reduce(state: GState, action: GAction): GState {
  if (state.phase === "over") return state;
  const s: GState = structuredClone(state);
  const rng = new Rng(s.rng);
  const p = s.patient;
  const c = getCase(p.caseId);
  const keys = keysOf(c);
  const actor = s.players.find((x) => x.id === action.by);

  const event = (tone: PatientEvent["tone"], title: string, text: string, ref?: string) => {
    p.events = [{ id: s.seq++, minute: p.minutes, tone, title, text, by: actor?.name, ref }, ...p.events].slice(0, 60);
  };

  const keysCovered = () => keys.every((k) => p.covered.includes(k));

  const close = (status: "saved" | "lost", lostReason?: "arrest" | "time") => {
    p.status = status;
    p.lostReason = lostReason;
    const { score, stars } = scoreOf(p);
    s.results.push({ caseId: p.caseId, status, minutes: p.minutes, stability: Math.round(p.stability), score, stars });
    s.phase = "debrief";
  };

  /** Hace pasar `m` minutos; el paciente empeora si faltan tratamientos clave */
  const elapse = (m: number) => {
    const stable = keysCovered();
    for (let i = 0; i < m && p.status === "active"; i++) {
      p.minutes++;
      p.stability = clamp(p.stability + (stable ? 1 : -c.decay), 0, 100);
      if (p.stability <= 0) {
        event("bad", "Paro cardiorrespiratorio", "El paciente se descompensó antes de recibir lo que necesitaba.");
        close("lost", "arrest");
      } else if (p.minutes >= MAX_MINUTES) {
        event("bad", "Se acabó el tiempo", "Pasó la hora sin resolver el caso: el paciente fue derivado grave.");
        close("lost", "time");
      }
    }
  };

  const checkSaved = () => {
    if (p.status === "active" && p.dxOk && keysCovered()) {
      event("good", "Paciente estabilizado", "Tratamiento completo y diagnóstico correcto.");
      close("saved");
    }
  };

  const passTurn = () => {
    if (s.players.length > 1) s.turn = (s.turn + 1) % s.players.length;
  };

  const isTurn = action.by === actorId(s);

  switch (action.type) {
    case "start": {
      if (s.phase !== "brief") return state;
      s.phase = "active";
      event("info", "Llega el paciente", c.patient.complaint);
      break;
    }
    case "exam": {
      if (s.phase !== "active" || !isTurn || p.exams.includes(action.id)) return state;
      const ex = getExam(action.id);
      if (!ex) return state;
      p.exams.push(action.id);
      elapse(ex.minutes);
      if (p.status === "active") event("result", ex.label, c.results[action.id] ?? ex.normal, `exam:${action.id}`);
      passTurn();
      break;
    }
    case "explore": {
      const region = REGIONS.find((r) => r.id === action.region);
      if (s.phase !== "active" || !isTurn || !region || p.explored.includes(region.id)) return state;
      p.explored.push(region.id);
      elapse(EXPLORE_MINUTES);
      if (p.status === "active") event("result", `Examen físico · ${region.label}`, c.physical[region.id] ?? region.normal, `explore:${region.id}`);
      passTurn();
      break;
    }
    case "treat": {
      if (s.phase !== "active" || !isTurn || p.treatments.includes(action.id)) return state;
      const tr = getTreatment(action.id);
      if (!tr) return state;
      elapse(tr.minutes);
      if (p.status !== "active") break;
      const e = effectOf(c, action.id, p.exams);
      p.treatments.push(action.id);
      if (e.key && !p.covered.includes(e.key)) p.covered.push(e.key);
      p.stability = clamp(p.stability + STABILITY_DELTA[e.effect], 0, 100);
      if (e.effect === "harmful") p.harmful++;
      event(e.effect === "harmful" ? "bad" : e.effect === "neutral" ? "info" : "good", tr.label, e.feedback, `treat:${action.id}`);
      if (p.stability <= 0) {
        event("bad", "Paro cardiorrespiratorio", "El tratamiento empeoró al paciente.");
        close("lost", "arrest");
      } else checkSaved();
      passTurn();
      break;
    }
    case "diagnose": {
      if (s.phase !== "active" || !isTurn || p.dxOk || p.dxTried.includes(action.index)) return state;
      const option = p.dxOptions[action.index];
      if (option === undefined) return state;
      elapse(DX_MINUTES);
      if (p.status !== "active") break;
      p.dxTried.push(action.index);
      if (option === c.diagnosis.correct) {
        p.dxOk = true;
        event("good", `Diagnóstico: ${option}`, c.diagnosis.explanation);
        checkSaved();
      } else {
        p.stability = clamp(p.stability - 8, 0, 100);
        event("bad", `Diagnóstico: ${option}`, "No es correcto. Revisa la historia y los exámenes.");
      }
      passTurn();
      break;
    }
    case "tick": {
      if (s.phase !== "active" || !s.realtime) return state;
      elapse(1);
      break;
    }
    case "next": {
      if (s.phase !== "debrief") return state;
      if (s.index + 1 >= s.caseIds.length) {
        s.phase = "over";
        break;
      }
      s.index++;
      s.patient = newPatient(rng, s.caseIds[s.index]);
      s.phase = "brief";
      break;
    }
  }

  s.rng = rng.state;
  return s;
}
