import type { V3 } from "./bones";

/**
 * Duelo online de Osteo Cards. El anfitrión (quien paga la sala) es la autoridad:
 * guarda este estado, aplica las acciones con `duelReduce` y lo publica a la sala.
 * Los turnos se alternan empezando por el anfitrión; cada turno tiene su temporizador.
 * Gana quien acierta más; si empatan, quien tardó menos en total.
 */

export const DUEL_TURNS = 6;
/** Tiempo por turno */
export const TURN_MS = 30_000;
/** Margen del anfitrión antes de dar por vencido un turno (latencia, carga del modelo) */
export const TURN_GRACE_MS = 6_000;
/** Si nadie toca «Siguiente», el anfitrión avanza solo */
export const REVEAL_MS = 9_000;

export interface DuelPlayer {
  id: string;
  name: string;
}

/** Ronda serializable: lo justo para reconstruirla en cualquier dispositivo */
export interface DuelRound {
  cardId: string;
  mirror: boolean;
  options: string[];
  answer: number;
  player: number;
}

export interface DuelAnswer {
  choice?: number;
  tap?: { pos: V3; mesh: string };
}

export interface DuelResult extends DuelAnswer {
  player: number;
  correct: boolean;
  ms: number;
  timedOut: boolean;
}

export interface DuelState {
  v: 1;
  id: string;
  players: DuelPlayer[];
  rounds: DuelRound[];
  turn: number;
  phase: "turn" | "reveal" | "done";
  /** Reloj del anfitrión: cuándo empezó la fase actual (para los vencimientos) */
  phaseAt: number;
  results: DuelResult[];
}

export type DuelAction =
  | ({ type: "answer"; by: string; turn: number; ms: number } & DuelAnswer)
  | { type: "timeout"; turn: number }
  | { type: "next"; turn: number };

export function createDuel(id: string, players: DuelPlayer[], rounds: Omit<DuelRound, "player">[], now: number): DuelState {
  return {
    v: 1,
    id,
    players: players.slice(0, 2),
    rounds: rounds.map((r, i) => ({ ...r, player: i % 2 })),
    turn: 0,
    phase: "turn",
    phaseAt: now,
    results: []
  };
}

/** Aplica una acción. Devuelve el mismo objeto si la acción no corresponde (duplicada, fuera de turno). */
export function duelReduce(s: DuelState, a: DuelAction, judge: (round: DuelRound, ans: DuelAnswer) => boolean, now: number): DuelState {
  if (a.turn !== s.turn) return s;
  const round = s.rounds[s.turn];
  if (!round) return s;

  if (a.type === "answer" || a.type === "timeout") {
    if (s.phase !== "turn") return s;
    if (a.type === "answer" && s.players[round.player]?.id !== a.by) return s;
    const timedOut = a.type === "timeout";
    const ms = timedOut ? TURN_MS : Math.max(0, Math.min(TURN_MS, Math.round(a.ms)));
    const ans: DuelAnswer = a.type === "answer" ? { choice: a.choice, tap: a.tap } : {};
    const correct = !timedOut && judge(round, ans);
    return { ...s, phase: "reveal", phaseAt: now, results: [...s.results, { player: round.player, correct, ms, timedOut, ...ans }] };
  }

  if (a.type === "next") {
    if (s.phase !== "reveal") return s;
    const last = s.turn + 1 >= s.rounds.length;
    return { ...s, turn: last ? s.turn : s.turn + 1, phase: last ? "done" : "turn", phaseAt: now };
  }
  return s;
}

/** Acción automática del anfitrión si el turno o la revelación se pasaron de tiempo */
export function duelTick(s: DuelState, now: number): DuelAction | null {
  if (s.phase === "turn" && now - s.phaseAt > TURN_MS + TURN_GRACE_MS) return { type: "timeout", turn: s.turn };
  if (s.phase === "reveal" && now - s.phaseAt > REVEAL_MS) return { type: "next", turn: s.turn };
  return null;
}

export interface DuelScore {
  player: number;
  name: string;
  correct: number;
  answered: number;
  ms: number;
}

export function duelScores(s: DuelState): DuelScore[] {
  return s.players.map((p, i) => {
    const mine = s.results.filter((r) => r.player === i);
    return { player: i, name: p.name, correct: mine.filter((r) => r.correct).length, answered: mine.length, ms: mine.reduce((a, r) => a + r.ms, 0) };
  });
}

/** Índice del ganador o -1 si hay empate total. Más aciertos gana; a igualdad, menos tiempo. */
export function duelWinner(s: DuelState): number {
  const [a, b] = duelScores(s);
  if (!a || !b) return -1;
  if (a.correct !== b.correct) return a.correct > b.correct ? 0 : 1;
  if (a.ms !== b.ms) return a.ms < b.ms ? 0 : 1;
  return -1;
}

export const fmtSecs = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
