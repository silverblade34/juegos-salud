import { Rng } from "@/core/rng";
import type { Pack } from "@/core/content/schema";

/**
 * MediPolis: carrera por el hospital. Tiras el dado, avanzas y respondes la pregunta
 * de la casilla donde caes. Si aciertas te quedas ahí; si fallas giras la ruleta de
 * complicaciones (retroceder, perder turno, volver al refugio…). Gana quien llega
 * primero al Alta médica (o quien llegó más lejos al terminar las rondas).
 *
 * Función pura (estado, acción) -> estado, igual que los demás juegos de mesa:
 *  - en modo local o solo la UI la llama directamente (los bots también despachan acciones);
 *  - en modo sala la ejecuta solo el anfitrión y publica el estado resultante.
 * Todo el azar sale de `rng` dentro del estado, así es reproducible y serializable.
 */

/* ------------------------------------------------------------ tablero */

export type TileKind = "start" | "question" | "bonus" | "rest" | "ambulance" | "complication" | "goal";

export interface Tile {
  kind: TileKind;
  name: string;
  /** Tema (solo casillas de pregunta): índice en `state.topics` */
  group?: number;
}

export const GROUP_COLORS = ["#3d8bd6", "#8f5bd0", "#e07a1f", "#2e9e5b", "#d6455d", "#c9a400"] as const;

const NAMES: Record<string, [TileKind, string]> = {
  S: ["start", "Ingreso"],
  Q: ["question", "Pregunta"],
  B: ["bonus", "Pregunta de oro"],
  R: ["rest", "Refugio"],
  A: ["ambulance", "Ambulancia"],
  C: ["complication", "Complicación"],
  F: ["goal", "Alta médica"]
};

export type BoardSize = "small" | "medium" | "large";
export type QuestionDifficulty = "easy" | "medium" | "hard";

const BOARD_CONFIGS: Record<BoardSize, { grid: number; layout: string }> = {
  small: { grid: 7, layout: "SQQQBQRQQCQQBAQQCQBRQQCF" },
  medium: { grid: 8, layout: "SQQQBQQRQQCQQBAQQQCQBRQQCQQF" },
  large: { grid: 10, layout: "SQQQBQQRQQCQQBAQQQQCQQBRQQCQQBQQCQRF" }
};

function buildTiles(layout: string): Tile[] {
  let g = 0;
  return [...layout].map((ch) => {
    const [kind, name] = NAMES[ch];
    return kind === "question" ? { kind, name, group: g++ % GROUP_COLORS.length } : { kind, name };
  });
}

const TILE_CACHE: Record<BoardSize, Tile[]> = {
  small: buildTiles(BOARD_CONFIGS.small.layout),
  medium: buildTiles(BOARD_CONFIGS.medium.layout),
  large: buildTiles(BOARD_CONFIGS.large.layout)
};

export const tilesFor = (size: BoardSize = "large") => TILE_CACHE[size] ?? TILE_CACHE.large;

/** Casillas de la partida: cada partida baraja su tablero (las guardadas antes usan el fijo) */
export const boardOf = (s: Pick<MState, "boardSize" | "board">) => s.board ?? tilesFor(s.boardSize ?? "medium");

const REFUGE_MIN_GAP = 5;

/**
 * Baraja las casillas especiales del tablero (pregunta de oro, refugio, ambulancia,
 * complicación) y los colores de las preguntas, manteniendo la cantidad de cada una y
 * reglas para que sea justo: Ingreso y Alta en su lugar, arranque con preguntas,
 * especiales separadas, refugios repartidos y la ambulancia lejos de la meta.
 */
export function shuffledBoard(size: BoardSize, rng: Rng): Tile[] {
  const base = (BOARD_CONFIGS[size] ?? BOARD_CONFIGS.large).layout;
  const last = base.length - 1;
  const specials = [...base.slice(1, last)].filter((c) => c !== "Q");
  const ok = (layout: string[]) => {
    let prevRefuge = 0;
    for (let i = 1; i < last; i++) {
      const c = layout[i];
      if (c === "Q") continue;
      if (i < 3 || i > last - 2) return false;
      // dos especiales iguales seguidas (p. ej. dos complicaciones) no
      if (layout[i - 1] === c) return false;
      if (c === "A" && i > last - 6) return false;
      if (c === "R") {
        if (i - prevRefuge < REFUGE_MIN_GAP) return false;
        prevRefuge = i;
      }
    }
    return true;
  };
  let layout = [...base];
  for (let tries = 0; tries < 500; tries++) {
    const inner = rng.shuffle([...specials, ...Array(last - 1 - specials.length).fill("Q")]);
    const cand = ["S", ...inner, "F"];
    if (ok(cand)) {
      layout = cand;
      break;
    }
  }
  // colores repartidos parejo pero en orden distinto cada vez
  const qCount = layout.filter((c) => c === "Q").length;
  const groups = rng.shuffle(Array.from({ length: qCount }, (_, i) => i % GROUP_COLORS.length));
  let g = 0;
  return layout.map((ch) => {
    const [kind, name] = NAMES[ch];
    return kind === "question" ? { kind, name, group: groups[g++] } : { kind, name };
  });
}

/** Cada tema de casilla necesita al menos estas preguntas para no repetirse en la partida */
export const MIN_TOPIC_QUESTIONS = 4;
export const gridFor = (size: BoardSize = "large") => (BOARD_CONFIGS[size] ?? BOARD_CONFIGS.large).grid;

export const TILES: Tile[] = TILE_CACHE.medium;

export const BOARD_SIZE = TILES.length;
export const LAST = BOARD_SIZE - 1;

export const RULES = {
  bonusAdvance: 2,
  ambulanceAdvance: 3,
  secondChanceBack: 4,
  defaultRounds: 16
} as const;

/* -------------------------------------------------- ruleta de complicaciones */

export type WheelFx = "back" | "skip" | "refuge" | "diceBack" | "swapLast" | "second" | "safe";

export const WHEEL: { label: string; short: string; fx: WheelFx; v?: number; color: string }[] = [
  { label: "Retrocede 2 casillas", short: "Retrocede 2", fx: "back", v: 2, color: "#d6455d" },
  { label: "Pierdes tu próximo turno", short: "Pierdes turno", fx: "skip", color: "#5b6478" },
  { label: "Vuelves al refugio anterior", short: "Al refugio", fx: "refuge", color: "#2e9e5b" },
  { label: "Tira el dado y retrocede esa cantidad", short: "Dado atrás", fx: "diceBack", color: "#e07a1f" },
  { label: "Retrocede 3 casillas", short: "Retrocede 3", fx: "back", v: 3, color: "#a8233a" },
  { label: "Cambias de lugar con el último", short: "Cambio de lugar", fx: "swapLast", color: "#8f5bd0" },
  { label: "Segunda oportunidad: otra pregunta (si fallas, retrocedes 4)", short: "2.ª oportunidad", fx: "second", color: "#3d8bd6" },
  { label: "¡Te salvaste! No pasa nada", short: "¡Salvado!", fx: "safe", color: "#c9a400" }
];

/* ---------------------------------------------------------------- estado */

export interface MPlayer {
  id: string;
  name: string;
  color: string;
  /** Personaje (índice en la lista de personajes de la UI) */
  char: number;
  pos: number;
  /** Turnos que pierde */
  skip: number;
  bot?: boolean;
  correct: number;
  answered: number;
}

export type QuestionPurpose = "tile" | "bonus" | "second";

export type Pending =
  | { kind: "roll" }
  | { kind: "question"; purpose: QuestionPurpose; topic: string | null; qIndex: number; order: number[]; chosen?: number; correct?: boolean }
  | { kind: "wheel"; slot?: number; spin: number; back?: number }
  | { kind: "over"; winnerId: string; reason: "goal" | "rounds" };

export interface LogEntry {
  id: number;
  tone: "info" | "good" | "bad" | "gold";
  text: string;
}

/** Reacción de una ficha (globo de diálogo + animación) */
export interface Reaction {
  id: number;
  playerId: string;
  mood: "happy" | "sad" | "neutral";
  text: string;
}

export interface MState {
  rng: number;
  packId: string;
  boardSize: BoardSize;
  difficulty: QuestionDifficulty;
  /** Tema del pack asignado a cada color de casilla */
  topics: string[];
  /** Tablero barajado de esta partida (si falta, el fijo de `boardSize`) */
  board?: Tile[];
  players: MPlayer[];
  current: number;
  round: number;
  maxRounds: number;
  pending: Pending;
  die: { v: number; nonce: number } | null;
  log: LogEntry[];
  reaction: Reaction | null;
  /** Preguntas recientes (para no repetir) */
  recent: number[];
  seq: number;
}

export type MAction =
  | { type: "roll"; by: string }
  | { type: "answer"; by: string; index: number }
  | { type: "spin"; by: string }
  | { type: "continue"; by: string };

export type MIntent = MAction extends infer A ? (A extends MAction ? Omit<A, "by"> : never) : never;

export const PLAYER_COLORS = ["#f4606f", "#8f7ad0", "#c065d8", "#3d8bd6"];

const mcqIndexes = (pack: Pack) => pack.questions.flatMap((q, i) => (q.type === "mcq" ? [i] : []));

export function createState(opts: {
  seed: number;
  pack: Pack;
  players: { id: string; name: string; bot?: boolean; char?: number }[];
  maxRounds?: number;
  boardSize?: BoardSize;
  difficulty?: QuestionDifficulty;
  /** Ids de preguntas vistas en partidas anteriores: se evitan mientras haya otras */
  avoid?: string[];
}): MState {
  const rng = new Rng(opts.seed);
  const difficulty = opts.difficulty ?? "hard";
  const boardSize = opts.boardSize ?? "large";
  const all = mcqIndexes(opts.pack);
  // temas con suficientes preguntas (en la dificultad elegida) van primero; los flojos solo rellenan
  const count = new Map<string, number>();
  const inDiff = (i: number) => {
    const d = opts.pack.questions[i].difficulty;
    return difficulty === "hard" ? d >= 2 : difficulty === "easy" ? d <= 1 : true;
  };
  for (const i of all) if (inDiff(i)) count.set(opts.pack.questions[i].topic, (count.get(opts.pack.questions[i].topic) ?? 0) + 1);
  const allTopics = [...new Set(all.map((i) => opts.pack.questions[i].topic))];
  const strong = rng.shuffle(allTopics.filter((t) => (count.get(t) ?? 0) >= MIN_TOPIC_QUESTIONS));
  const weak = rng.shuffle(allTopics.filter((t) => (count.get(t) ?? 0) < MIN_TOPIC_QUESTIONS)).sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0));
  const ordered = strong.length >= GROUP_COLORS.length ? strong : [...strong, ...weak];
  const topics = GROUP_COLORS.map((_, g) => ordered[g % ordered.length] ?? opts.pack.subject);
  const idIndex = new Map(opts.pack.questions.map((q, i) => [q.id, i]));
  const keep = Math.max(1, Math.floor(all.length * 0.7));
  const recent = (opts.avoid ?? []).map((id) => idIndex.get(id)).filter((i): i is number => i !== undefined).slice(0, keep);
  return {
    rng: rng.state,
    packId: opts.pack.id,
    boardSize,
    difficulty,
    topics,
    board: shuffledBoard(boardSize, rng),
    players: opts.players.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, color: PLAYER_COLORS[i % PLAYER_COLORS.length], char: p.char ?? i % PLAYER_COLORS.length, pos: 0, skip: 0, correct: 0, answered: 0 })),
    current: 0,
    round: 1,
    maxRounds: opts.maxRounds ?? RULES.defaultRounds,
    pending: { kind: "roll" },
    die: null,
    log: [{ id: 0, tone: "info", text: "Comienza la carrera. Responde bien para quedarte; si fallas, gira la ruleta de complicaciones." }],
    reaction: null,
    recent,
    seq: 1
  };
}

/** Ruleta activa: sin "Pierdes turno" cuando se juega contra bots */
export const activeWheel = (s: Pick<MState, "players">) => (s.players.some((p) => p.bot) ? WHEEL.filter((w) => w.fx !== "skip") : WHEEL);

/** Quién puede actuar ahora */
export const actorId = (s: MState) => s.players[s.current]?.id;

/** Ranking: más avanzado primero; a igual casilla, más aciertos */
export const standings = (s: MState) => [...s.players].sort((a, b) => b.pos - a.pos || b.correct - a.correct || a.answered - b.answered);

/** Refugio (o Ingreso) más cercano detrás de `pos` */
export const refugeBehind = (pos: number, tiles: Tile[] = TILES) => {
  for (let i = pos - 1; i > 0; i--) if (tiles[i]?.kind === "rest") return i;
  return 0;
};

/* --------------------------------------------------------------- reducer */

export function reduce(state: MState, action: MAction, pack: Pack): MState {
  if (state.pending.kind === "over") return state;
  if (action.by !== actorId(state)) return state;

  const s: MState = structuredClone(state);
  const tiles = boardOf(s);
  const lastIdx = tiles.length - 1;
  const rng = new Rng(s.rng);
  const me = s.players[s.current];
  const log = (tone: LogEntry["tone"], text: string) => {
    s.log = [{ id: s.seq++, tone, text }, ...s.log].slice(0, 50);
  };
  const react = (p: MPlayer, mood: Reaction["mood"], text: string) => {
    s.reaction = { id: s.seq++, playerId: p.id, mood, text };
  };

  const finish = (reason: "goal" | "rounds") => {
    const winner = reason === "goal" ? me : standings(s)[0];
    s.pending = { kind: "over", winnerId: winner.id, reason };
    react(winner, "happy", "¡Alta médica!");
    log("gold", reason === "goal" ? `${winner.name} llega al Alta médica y gana la carrera.` : `Fin de las rondas: ${winner.name} gana por llegar más lejos.`);
  };

  const endTurn = () => {
    let next = s.current;
    // avanza al siguiente jugador; los que tienen turnos perdidos los pagan aquí
    for (let safety = 0; safety < s.players.length * 4; safety++) {
      const prev = next;
      next = (next + 1) % s.players.length;
      if (next <= prev) s.round++;
      if (s.round > s.maxRounds) return finish("rounds");
      const p = s.players[next];
      if (p.skip > 0) {
        p.skip--;
        log("bad", `${p.name} pierde este turno.`);
        continue;
      }
      break;
    }
    s.current = next;
    s.pending = { kind: "roll" };
  };

  /** Mueve sin activar la casilla de llegada. Devuelve true si llegó a la meta. */
  const moveBy = (p: MPlayer, n: number) => {
    p.pos = Math.max(0, Math.min(lastIdx, p.pos + n));
    return p.pos === lastIdx;
  };

  const drawQuestion = (topic: string | null) => {
    const all = mcqIndexes(pack);
    const byDiff = (pool: number[]) => {
      if (s.difficulty === "hard") {
        const hard = pool.filter((i) => pack.questions[i].difficulty >= 2);
        return hard.length ? hard : pool;
      }
      if (s.difficulty === "easy") {
        const easy = pool.filter((i) => pack.questions[i].difficulty <= 1);
        return easy.length ? easy : pool;
      }
      return pool;
    };
    const fresh = (pool: number[]) => pool.filter((i) => !s.recent.includes(i));
    const byTopic = topic ? all.filter((i) => pack.questions[i].topic === topic) : all;
    let pool = fresh(byDiff(byTopic));
    if (!pool.length) pool = fresh(byDiff(all));
    if (!pool.length) pool = fresh(all);
    if (!pool.length) {
      s.recent = [];
      const diffTopic = byDiff(byTopic);
      pool = diffTopic.length ? diffTopic : byDiff(all);
    }
    const qIndex = rng.pick(pool);
    s.recent = [qIndex, ...s.recent].slice(0, Math.max(1, Math.floor(all.length * 0.7)));
    const q = pack.questions[qIndex];
    const n = q.type === "mcq" ? q.options.length : 2;
    return { qIndex, order: rng.shuffle([...Array(n).keys()]) };
  };

  const ask = (purpose: QuestionPurpose, topic: string | null) => {
    s.pending = { kind: "question", purpose, topic, ...drawQuestion(topic) };
  };

  const openWheel = () => {
    s.pending = { kind: "wheel", spin: s.seq++ };
  };

  const landOn = () => {
    const t = tiles[me.pos];
    switch (t.kind) {
      case "question":
        react(me, "neutral", "¡Pregunta!");
        return ask("tile", s.topics[t.group!]);
      case "bonus":
        react(me, "neutral", "¡Pregunta de oro!");
        return ask("bonus", null);
      case "complication":
        react(me, "sad", "¡Complicación!");
        log("bad", `${me.name} cae en Complicación y debe girar la ruleta.`);
        return openWheel();
      case "ambulance":
        react(me, "happy", "¡Sirena!");
        log("good", `${me.name} sube a la Ambulancia y avanza ${RULES.ambulanceAdvance} casillas.`);
        if (moveBy(me, RULES.ambulanceAdvance)) return finish("goal");
        return endTurn();
      case "rest":
        react(me, "happy", "Zona segura");
        log("info", `${me.name} descansa en el Refugio.`);
        return endTurn();
      default:
        return endTurn();
    }
  };

  const p = s.pending;
  switch (action.type) {
    case "roll": {
      if (p.kind !== "roll") return state;
      const v = 1 + rng.int(6);
      s.die = { v, nonce: s.seq++ };
      log("info", `${me.name} sacó ${v}.`);
      if (moveBy(me, v)) finish("goal");
      else landOn();
      break;
    }
    case "answer": {
      if (p.kind !== "question" || p.chosen !== undefined) return state;
      const q = pack.questions[p.qIndex];
      if (q.type !== "mcq" || action.index < 0 || action.index >= p.order.length) return state;
      p.chosen = action.index;
      p.correct = p.order[action.index] === q.answer;
      me.answered++;
      if (p.correct) me.correct++;
      react(me, p.correct ? "happy" : "sad", p.correct ? "¡Lo sabía!" : "¡Ups!");
      break;
    }
    case "spin": {
      if (p.kind !== "wheel" || p.slot !== undefined) return state;
      const wheel = activeWheel(s);
      p.slot = rng.int(wheel.length);
      if (wheel[p.slot].fx === "diceBack") p.back = 1 + rng.int(6);
      break;
    }
    case "continue": {
      if (p.kind === "question" && p.chosen !== undefined) {
        if (p.purpose === "tile") {
          if (p.correct) {
            log("good", `${me.name} respondió bien y se queda en la casilla ${me.pos}.`);
            endTurn();
          } else {
            log("bad", `${me.name} falló: gira la ruleta de complicaciones.`);
            openWheel();
          }
        } else if (p.purpose === "bonus") {
          if (p.correct) {
            log("gold", `${me.name} acierta la pregunta de oro y avanza ${RULES.bonusAdvance}.`);
            if (moveBy(me, RULES.bonusAdvance)) {
              finish("goal");
              break;
            }
          } else log("info", `${me.name} no acertó la pregunta de oro, pero no pierde nada.`);
          endTurn();
        } else {
          if (p.correct) {
            log("good", `${me.name} aprovecha la segunda oportunidad y se queda.`);
          } else {
            moveBy(me, -RULES.secondChanceBack);
            react(me, "sad", `¡Atrás ${RULES.secondChanceBack}!`);
            log("bad", `${me.name} falla de nuevo y retrocede ${RULES.secondChanceBack} casillas.`);
          }
          endTurn();
        }
      } else if (p.kind === "wheel" && p.slot !== undefined) {
        const wheel = activeWheel(s);
        const w = wheel[p.slot];
        switch (w.fx) {
          case "back":
            moveBy(me, -w.v!);
            react(me, "sad", `¡Atrás ${w.v}!`);
            log("bad", `${me.name} retrocede ${w.v} casillas.`);
            break;
          case "diceBack":
            moveBy(me, -(p.back ?? 1));
            react(me, "sad", `¡Atrás ${p.back}!`);
            log("bad", `${me.name} sacó ${p.back} y retrocede ${p.back} casillas.`);
            break;
          case "skip":
            me.skip++;
            react(me, "sad", "¡Nooo!");
            log("bad", `${me.name} perderá su próximo turno.`);
            break;
          case "refuge": {
            const to = refugeBehind(me.pos, tiles);
            me.pos = to;
            react(me, "sad", "Al refugio…");
            log("bad", `${me.name} vuelve a ${tiles[to].name} (casilla ${to}).`);
            break;
          }
          case "swapLast": {
            const others = s.players.filter((o) => o.id !== me.id && o.pos < me.pos);
            if (others.length) {
              const last = others.reduce((a, b) => (b.pos < a.pos ? b : a));
              [me.pos, last.pos] = [last.pos, me.pos];
              react(me, "sad", "¡Cambio!");
              log("bad", `${me.name} cambia de lugar con ${last.name}.`);
            } else {
              moveBy(me, -1);
              react(me, "sad", "¡Atrás 1!");
              log("bad", `${me.name} ya es el último: retrocede 1 casilla.`);
            }
            break;
          }
          case "second":
            react(me, "neutral", "¡Otra más!");
            log("info", `${me.name} tiene una segunda oportunidad.`);
            ask("second", tiles[me.pos].group !== undefined ? s.topics[tiles[me.pos].group!] : null);
            s.rng = rng.state;
            return s;
          case "safe":
            react(me, "happy", "¡Uf, me salvé!");
            log("good", `${me.name} se salva: no pasa nada.`);
            break;
        }
        endTurn();
      } else return state;
      break;
    }
  }

  s.rng = rng.state;
  return s;
}

/* ------------------------------------------------------------------ bots */

/** Decide la próxima acción de un bot. `skill` = probabilidad de acertar (0–1). */
export function botIntent(s: MState, pack: Pack, skill: number, random: () => number = Math.random): MIntent | null {
  const me = s.players[s.current];
  if (!me?.bot) return null;
  const p = s.pending;
  switch (p.kind) {
    case "roll":
      return { type: "roll" };
    case "question": {
      if (p.chosen !== undefined) return { type: "continue" };
      const q = pack.questions[p.qIndex];
      const right = q.type === "mcq" ? p.order.indexOf(q.answer) : 0;
      if (random() < skill) return { type: "answer", index: right };
      const wrong = p.order.map((_, i) => i).filter((i) => i !== right);
      return { type: "answer", index: wrong[Math.floor(random() * wrong.length)] };
    }
    case "wheel":
      return p.slot === undefined ? { type: "spin" } : { type: "continue" };
    default:
      return null;
  }
}
