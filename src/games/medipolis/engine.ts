import { Rng } from "@/core/rng";
import type { Pack } from "@/core/content/schema";

/**
 * MediPolis: tablero de propiedades donde cada jugador construye su red hospitalaria.
 * Las propiedades son servicios de un hospital agrupados en alas; a cada ala se le
 * asigna un tema del pack elegido, así el mismo tablero sirve para cualquier carrera.
 *
 * Función pura (estado, acción) -> estado, igual que los demás juegos de mesa:
 *  - en modo local o solo la UI la llama directamente (los bots también despachan acciones);
 *  - en modo sala la ejecuta solo el anfitrión y publica el estado resultante.
 * Todo el azar sale de `rng` dentro del estado, así es reproducible y serializable.
 */

/* ------------------------------------------------------------ tablero */

export type TileKind = "start" | "prop" | "card" | "tax" | "guard" | "library" | "toGuard" | "congress";

export interface Tile {
  kind: TileKind;
  name: string;
  /** Ala del hospital (solo propiedades) */
  group?: number;
}

export const GROUPS = [
  { wing: "Admisión", color: "#b45309" },
  { wing: "Consultorios", color: "#38bdf8" },
  { wing: "Laboratorio", color: "#e879f9" },
  { wing: "Imágenes", color: "#fb923c" },
  { wing: "Farmacia", color: "#f87171" },
  { wing: "Hospitalización", color: "#facc15" },
  { wing: "Centro quirúrgico", color: "#4ade80" },
  { wing: "Cuidados críticos", color: "#818cf8" }
] as const;

const P = (name: string, group: number): Tile => ({ kind: "prop", name, group });

export const TILES: Tile[] = [
  { kind: "start", name: "Inicio" },
  P("Triaje", 0),
  P("Admisión", 0),
  { kind: "card", name: "Caso clínico" },
  P("Consulta externa", 1),
  P("Tópico", 1),
  { kind: "guard", name: "Guardia" },
  P("Laboratorio", 2),
  { kind: "tax", name: "Matrícula" },
  P("Banco de sangre", 2),
  P("Rayos X", 3),
  P("Ecografía", 3),
  { kind: "library", name: "Biblioteca" },
  P("Farmacia", 4),
  P("Esterilización", 4),
  { kind: "card", name: "Caso clínico" },
  P("Pediatría", 5),
  P("Maternidad", 5),
  { kind: "toGuard", name: "¡A guardia!" },
  P("Sala de operaciones", 6),
  { kind: "congress", name: "Congreso" },
  P("Recuperación", 6),
  P("UCI", 7),
  P("Emergencia", 7)
];

export const BOARD_SIZE = TILES.length;
export const GUARD_TILE = TILES.findIndex((t) => t.kind === "guard");

export const RULES = {
  startCash: 800,
  salary: 120,
  tax: 80,
  congressReward: 80,
  quizReward: 100,
  maxLevel: 3,
  defaultRounds: 12
} as const;

export const priceOf = (tile: number) => 60 + (TILES[tile].group ?? 0) * 20;
export const upgradeCostOf = (tile: number) => priceOf(tile) / 2;
export const baseRentOf = (tile: number) => Math.round(priceOf(tile) * 0.15);
const LEVEL_MULT = [1, 3, 5, 8];

/** Valor de una propiedad para el patrimonio y la venta al banco */
export const valueOf = (tile: number, level: number) => priceOf(tile) + level * upgradeCostOf(tile);

export const groupTiles = (group: number) => TILES.flatMap((t, i) => (t.group === group ? [i] : []));

/* ------------------------------------------------------------- tarjetas */

export const CARDS = [
  { text: "Tu paciente evolucionó muy bien. Cobras 80.", fx: "cash", v: 80 },
  { text: "Publicaste un artículo científico. Cobras 120.", fx: "cash", v: 120 },
  { text: "Historia clínica incompleta: multa de 60.", fx: "cash", v: -60 },
  { text: "Olvidaste la higiene de manos: pagas 40.", fx: "cash", v: -40 },
  { text: "Te llaman de emergencia: vas directo a Guardia.", fx: "guard", v: 0 },
  { text: "Pase de visita: avanza hasta Inicio y cobra tu sueldo.", fx: "goto", v: 0 },
  { text: "Pregunta relámpago: si aciertas cobras 100.", fx: "quiz", v: RULES.quizReward },
  { text: "Interconsulta: retrocede 3 casillas.", fx: "move", v: -3 },
  { text: "Beca de investigación: cada jugador te da 20.", fx: "collect", v: 20 },
  { text: "Campaña de donación de sangre: das 20 a cada jugador.", fx: "collect", v: -20 },
  { text: "Pregunta relámpago: si aciertas cobras 100.", fx: "quiz", v: RULES.quizReward },
  { text: "Congreso internacional: avanza 4 casillas.", fx: "move", v: 4 }
] as const;

/* ---------------------------------------------------------------- estado */

export interface MPlayer {
  id: string;
  name: string;
  color: string;
  cash: number;
  pos: number;
  /** Turnos que pierde por estar de guardia */
  guard: number;
  out: boolean;
  bot?: boolean;
  correct: number;
  answered: number;
}

export interface Owned {
  owner: string;
  level: number;
}

export type QuestionPurpose = "buy" | "upgrade" | "rent" | "bonus";

export type Pending =
  | { kind: "roll" }
  | { kind: "buy"; tile: number }
  | { kind: "upgrade"; tile: number }
  | { kind: "question"; purpose: QuestionPurpose; tile?: number; reward?: number; qIndex: number; order: number[]; chosen?: number; correct?: boolean }
  | { kind: "card"; card: number }
  | { kind: "over"; winnerId: string; reason: "rounds" | "bankrupt" };

export interface LogEntry {
  id: number;
  tone: "info" | "good" | "bad" | "gold";
  text: string;
}

export interface MState {
  rng: number;
  packId: string;
  /** Tema del pack asignado a cada ala */
  topics: string[];
  players: MPlayer[];
  current: number;
  round: number;
  maxRounds: number;
  owned: Record<number, Owned>;
  pending: Pending;
  dice: { a: number; b: number; nonce: number } | null;
  log: LogEntry[];
  /** Preguntas recientes (para no repetir) */
  recent: number[];
  cardDeck: number[];
  seq: number;
}

export type MAction =
  | { type: "roll"; by: string }
  | { type: "accept"; by: string }
  | { type: "decline"; by: string }
  | { type: "answer"; by: string; index: number }
  | { type: "continue"; by: string };

export type MIntent = MAction extends infer A ? (A extends MAction ? Omit<A, "by"> : never) : never;

export const PLAYER_COLORS = ["#2dd4bf", "#f472b6", "#fbbf24", "#60a5fa"];

const mcqIndexes = (pack: Pack) => pack.questions.flatMap((q, i) => (q.type === "mcq" ? [i] : []));

export function createState(opts: { seed: number; pack: Pack; players: { id: string; name: string; bot?: boolean }[]; maxRounds?: number }): MState {
  const rng = new Rng(opts.seed);
  const allTopics = [...new Set(mcqIndexes(opts.pack).map((i) => opts.pack.questions[i].topic))];
  const shuffled = rng.shuffle(allTopics);
  const topics = GROUPS.map((_, g) => shuffled[g % shuffled.length] ?? opts.pack.subject);
  return {
    rng: rng.state,
    packId: opts.pack.id,
    topics,
    players: opts.players.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, color: PLAYER_COLORS[i % PLAYER_COLORS.length], cash: RULES.startCash, pos: 0, guard: 0, out: false, correct: 0, answered: 0 })),
    current: 0,
    round: 1,
    maxRounds: opts.maxRounds ?? RULES.defaultRounds,
    owned: {},
    pending: { kind: "roll" },
    dice: null,
    log: [{ id: 0, tone: "info", text: "Comienza la partida. Compra servicios respondiendo bien y construye tu red hospitalaria." }],
    recent: [],
    cardDeck: [],
    seq: 1
  };
}

/** Quién puede actuar ahora */
export const actorId = (s: MState) => s.players[s.current]?.id;

export const ownsGroup = (s: MState, playerId: string, group: number) => groupTiles(group).every((t) => s.owned[t]?.owner === playerId);

export function rentOf(s: MState, tile: number) {
  const o = s.owned[tile];
  if (!o) return 0;
  const mult = o.level === 0 ? (ownsGroup(s, o.owner, TILES[tile].group!) ? 2 : 1) : LEVEL_MULT[o.level];
  return baseRentOf(tile) * mult;
}

export const netWorth = (s: MState, p: MPlayer) =>
  p.cash + Object.entries(s.owned).reduce((a, [t, o]) => (o.owner === p.id ? a + valueOf(+t, o.level) : a), 0);

export const canUpgrade = (s: MState, p: MPlayer, tile: number) => {
  const o = s.owned[tile];
  return !!o && o.owner === p.id && o.level < RULES.maxLevel && ownsGroup(s, p.id, TILES[tile].group!) && p.cash >= upgradeCostOf(tile);
};

/** Ranking por patrimonio (los eliminados al final) */
export const standings = (s: MState) => [...s.players].sort((a, b) => Number(a.out) - Number(b.out) || netWorth(s, b) - netWorth(s, a));

/* --------------------------------------------------------------- reducer */

export function reduce(state: MState, action: MAction, pack: Pack): MState {
  if (state.pending.kind === "over") return state;
  if (action.by !== actorId(state)) return state;

  const s: MState = structuredClone(state);
  const rng = new Rng(s.rng);
  const me = s.players[s.current];
  const byId = (id: string) => s.players.find((p) => p.id === id)!;
  const log = (tone: LogEntry["tone"], text: string) => {
    s.log = [{ id: s.seq++, tone, text }, ...s.log].slice(0, 50);
  };

  const finish = (reason: "rounds" | "bankrupt") => {
    const winner = standings(s)[0];
    s.pending = { kind: "over", winnerId: winner.id, reason };
    log("gold", reason === "bankrupt" ? `${winner.name} es el último en pie y gana la partida.` : `Fin de la partida: ${winner.name} gana con el mayor patrimonio.`);
  };

  /** Vende propiedades al banco (las de menor valor primero) hasta cubrir `need` */
  const liquidate = (p: MPlayer, need: number) => {
    const mine = Object.entries(s.owned)
      .filter(([, o]) => o.owner === p.id)
      .map(([t, o]) => ({ tile: +t, level: o.level }))
      .sort((a, b) => valueOf(a.tile, a.level) - valueOf(b.tile, b.level));
    for (const m of mine) {
      if (p.cash >= need) break;
      const got = Math.floor(valueOf(m.tile, m.level) / 2);
      p.cash += got;
      delete s.owned[m.tile];
      log("bad", `${p.name} vende ${TILES[m.tile].name} al banco por ${got}.`);
    }
  };

  const bankrupt = (p: MPlayer) => {
    p.out = true;
    p.cash = 0;
    for (const [t, o] of Object.entries(s.owned)) if (o.owner === p.id) delete s.owned[+t];
    log("bad", `${p.name} quedó en bancarrota y sale de la partida.`);
  };

  /** Cobra `amount` a `p`; si no alcanza, vende propiedades; si aun así no alcanza, quiebra */
  const pay = (p: MPlayer, amount: number, to?: MPlayer) => {
    if (amount <= 0) return;
    if (p.cash < amount) liquidate(p, amount);
    const paid = Math.min(amount, p.cash);
    p.cash -= paid;
    if (to) to.cash += paid;
    if (paid < amount) bankrupt(p);
  };

  const active = () => s.players.filter((p) => !p.out);

  const endTurn = () => {
    if (active().length <= 1) return finish("bankrupt");
    let next = s.current;
    // avanza al siguiente jugador activo; los que están de guardia pierden su turno
    for (let guardSafety = 0; guardSafety < s.players.length * 4; guardSafety++) {
      const prev = next;
      next = (next + 1) % s.players.length;
      if (next <= prev) s.round++;
      if (s.round > s.maxRounds) return finish("rounds");
      const p = s.players[next];
      if (p.out) continue;
      if (p.guard > 0) {
        p.guard--;
        log("bad", `${p.name} sigue de guardia y pierde el turno.`);
        continue;
      }
      break;
    }
    s.current = next;
    s.pending = { kind: "roll" };
  };

  const drawQuestion = (topic: string | null) => {
    const all = mcqIndexes(pack);
    const fresh = (pool: number[]) => pool.filter((i) => !s.recent.includes(i));
    const byTopic = topic ? all.filter((i) => pack.questions[i].topic === topic) : all;
    let pool = fresh(byTopic);
    if (!pool.length) pool = fresh(all);
    if (!pool.length) {
      s.recent = [];
      pool = byTopic.length ? byTopic : all;
    }
    const qIndex = rng.pick(pool);
    s.recent = [qIndex, ...s.recent].slice(0, Math.max(1, Math.floor(all.length * 0.7)));
    const q = pack.questions[qIndex];
    const n = q.type === "mcq" ? q.options.length : 2;
    return { qIndex, order: rng.shuffle([...Array(n).keys()]) };
  };

  const askQuestion = (purpose: QuestionPurpose, tile?: number, reward?: number) => {
    const topic = tile !== undefined ? s.topics[TILES[tile].group!] : null;
    s.pending = { kind: "question", purpose, tile, reward, ...drawQuestion(topic) };
  };

  const sendToGuard = (p: MPlayer) => {
    p.pos = GUARD_TILE;
    p.guard = 1;
    log("bad", `${p.name} va de guardia: pierde su próximo turno.`);
  };

  const moveBy = (n: number) => {
    const to = me.pos + n;
    if (n > 0 && to >= BOARD_SIZE) {
      me.cash += RULES.salary;
      log("good", `${me.name} pasa por Inicio y cobra su sueldo de ${RULES.salary}.`);
    }
    me.pos = ((to % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  };

  const landOn = () => {
    const t = TILES[me.pos];
    switch (t.kind) {
      case "prop": {
        const o = s.owned[me.pos];
        if (!o) {
          if (me.cash >= priceOf(me.pos)) s.pending = { kind: "buy", tile: me.pos };
          else {
            log("info", `${me.name} no tiene fondos para comprar ${t.name}.`);
            endTurn();
          }
        } else if (o.owner === me.id) {
          if (canUpgrade(s, me, me.pos)) s.pending = { kind: "upgrade", tile: me.pos };
          else {
            log("info", `${me.name} está en su propio servicio: ${t.name}.`);
            endTurn();
          }
        } else askQuestion("rent", me.pos);
        return;
      }
      case "card": {
        if (!s.cardDeck.length) s.cardDeck = rng.shuffle([...CARDS.keys()]);
        s.pending = { kind: "card", card: s.cardDeck.pop()! };
        return;
      }
      case "tax":
        log("bad", `${me.name} paga ${RULES.tax} de matrícula.`);
        pay(me, RULES.tax);
        return endTurn();
      case "toGuard":
        sendToGuard(me);
        return endTurn();
      case "congress":
        return askQuestion("bonus", undefined, RULES.congressReward);
      case "library":
        log("info", `${me.name} repasa tranquilo en la biblioteca.`);
        return endTurn();
      case "guard":
        log("info", `${me.name} solo está de visita en Guardia.`);
        return endTurn();
      default:
        return endTurn();
    }
  };

  const p = s.pending;
  switch (action.type) {
    case "roll": {
      if (p.kind !== "roll") return state;
      const a = 1 + rng.int(6);
      const b = 1 + rng.int(6);
      s.dice = { a, b, nonce: s.seq };
      log("info", `${me.name} sacó ${a + b}.`);
      moveBy(a + b);
      landOn();
      break;
    }
    case "accept": {
      if (p.kind === "buy" && me.cash >= priceOf(p.tile)) askQuestion("buy", p.tile);
      else if (p.kind === "upgrade" && canUpgrade(s, me, p.tile)) askQuestion("upgrade", p.tile);
      else return state;
      break;
    }
    case "decline": {
      if (p.kind !== "buy" && p.kind !== "upgrade") return state;
      endTurn();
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
      break;
    }
    case "continue": {
      if (p.kind === "question" && p.chosen !== undefined) {
        const tile = p.tile ?? -1;
        const name = tile >= 0 ? TILES[tile].name : "";
        if (p.purpose === "buy") {
          if (p.correct && !s.owned[tile] && me.cash >= priceOf(tile)) {
            me.cash -= priceOf(tile);
            s.owned[tile] = { owner: me.id, level: 0 };
            log("good", `${me.name} compra ${name} por ${priceOf(tile)}.`);
            if (ownsGroup(s, me.id, TILES[tile].group!)) log("gold", `${me.name} completa el ala de ${GROUPS[TILES[tile].group!].wing}: el alquiler se duplica.`);
          } else log("bad", `${me.name} falló y no pudo comprar ${name}.`);
        } else if (p.purpose === "upgrade") {
          const o = s.owned[tile];
          if (p.correct && o && canUpgrade(s, me, tile)) {
            me.cash -= upgradeCostOf(tile);
            o.level++;
            log("good", `${me.name} equipa ${name} al nivel ${o.level}.`);
          } else log("bad", `${me.name} falló y no pudo mejorar ${name}.`);
        } else if (p.purpose === "rent") {
          const o = s.owned[tile];
          const owner = o ? byId(o.owner) : null;
          if (owner && !owner.out) {
            const full = rentOf(s, tile);
            const due = p.correct ? Math.ceil(full / 2) : full;
            log(p.correct ? "info" : "bad", `${me.name} paga ${due} a ${owner.name} por usar ${name}${p.correct ? " (mitad por acertar)" : ""}.`);
            pay(me, due, owner);
          }
        } else if (p.purpose === "bonus") {
          if (p.correct) {
            me.cash += p.reward ?? 0;
            log("good", `${me.name} acierta y cobra ${p.reward}.`);
          } else log("bad", `${me.name} no acertó la pregunta.`);
        }
        endTurn();
      } else if (p.kind === "card") {
        const c = CARDS[p.card];
        log(c.v < 0 || c.fx === "guard" ? "bad" : "good", `${me.name}: ${c.text}`);
        if (c.fx === "cash") {
          if (c.v > 0) me.cash += c.v;
          else pay(me, -c.v);
          endTurn();
        } else if (c.fx === "guard") {
          sendToGuard(me);
          endTurn();
        } else if (c.fx === "goto") {
          moveBy((BOARD_SIZE - me.pos) % BOARD_SIZE || BOARD_SIZE);
          endTurn();
        } else if (c.fx === "move") {
          moveBy(c.v);
          landOn();
        } else if (c.fx === "collect") {
          for (const o of s.players) {
            if (o.id === me.id || o.out) continue;
            if (c.v > 0) pay(o, c.v, me);
            else pay(me, -c.v, o);
          }
          endTurn();
        } else askQuestion("bonus", undefined, c.v);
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
    case "buy":
      return me.cash - priceOf(p.tile) >= 100 ? { type: "accept" } : { type: "decline" };
    case "upgrade":
      return me.cash - upgradeCostOf(p.tile) >= 150 ? { type: "accept" } : { type: "decline" };
    case "question": {
      if (p.chosen !== undefined) return { type: "continue" };
      const q = pack.questions[p.qIndex];
      const right = q.type === "mcq" ? p.order.indexOf(q.answer) : 0;
      if (random() < skill) return { type: "answer", index: right };
      const wrong = p.order.map((_, i) => i).filter((i) => i !== right);
      return { type: "answer", index: wrong[Math.floor(random() * wrong.length)] };
    }
    case "card":
      return { type: "continue" };
    default:
      return null;
  }
}
