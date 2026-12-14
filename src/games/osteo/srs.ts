/**
 * Repetición espaciada estilo SM-2, simplificada para respuestas calificadas automáticamente.
 * grade: 0 = fallo, 1 = acierto con duda (lento o con pista), 2 = acierto, 3 = acierto rápido.
 */

export type Grade = 0 | 1 | 2 | 3;

export interface CardState {
  /** Próximo repaso (epoch ms) */
  due: number;
  /** Intervalo actual en días (0 = en aprendizaje) */
  ivl: number;
  ease: number;
  reps: number;
  lapses: number;
  last: number;
}

export const DAY = 86_400_000;
const MIN_EASE = 1.3;
const MAX_EASE = 2.8;
/** Tras un fallo la tarjeta vuelve pronto (mismo día) */
const RELEARN_MS = 10 * 60_000;

export function review(prev: CardState | undefined, grade: Grade, now: number): CardState {
  const s: CardState = prev ? { ...prev } : { due: now, ivl: 0, ease: 2.4, reps: 0, lapses: 0, last: now };
  s.last = now;
  if (grade === 0) {
    s.lapses += prev ? 1 : 0;
    s.reps = 0;
    s.ivl = 0;
    s.ease = Math.max(MIN_EASE, s.ease - 0.2);
    s.due = now + RELEARN_MS;
    return s;
  }
  s.ease = Math.min(MAX_EASE, Math.max(MIN_EASE, s.ease + (grade - 2) * 0.12));
  if (s.reps === 0) s.ivl = grade === 3 ? 2 : 1;
  else if (s.reps === 1) s.ivl = grade === 1 ? 2 : grade === 3 ? 5 : 3;
  else s.ivl = Math.max(s.ivl + 1, Math.round(s.ivl * s.ease * (grade === 1 ? 0.75 : grade === 3 ? 1.25 : 1)));
  s.ivl = Math.min(s.ivl, 365);
  s.reps += 1;
  s.due = now + s.ivl * DAY;
  return s;
}

export const isDue = (s: CardState | undefined, now: number) => !!s && s.due <= now;
/** Dominada: ya sobrevivió a un intervalo de una semana o más */
export const isMastered = (s: CardState | undefined) => !!s && s.ivl >= 7;
/** Estado aprendido pero aún frágil */
export const isLearning = (s: CardState | undefined) => !!s && s.ivl < 7;

/** Calificación automática a partir del resultado y el tiempo de respuesta */
export function gradeFor(correct: boolean, ms: number, hinted = false): Grade {
  if (!correct) return 0;
  if (hinted || ms > 20_000) return 1;
  return ms < 7_000 ? 3 : 2;
}
