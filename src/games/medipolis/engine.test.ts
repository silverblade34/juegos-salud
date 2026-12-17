import { describe, expect, it } from "vitest";
import { PACKS } from "@/core/content/packs";
import { activeWheel, actorId, boardOf, botIntent, createState, MIN_TOPIC_QUESTIONS, LAST, reduce, refugeBehind, TILES, tilesFor, WHEEL, type MAction, type MState } from "./engine";

const pack = PACKS.find((p) => p.id === "anatomia-general")!;
const bots = [
  { id: "a", name: "Ana", bot: true },
  { id: "b", name: "Beto", bot: true },
  { id: "c", name: "Caro", bot: true }
];

/** Juega una partida completa solo con bots (azar con semilla para que sea reproducible) */
function autoplay(seed: number, maxRounds = 16, skill = 0.6) {
  let r = seed;
  const random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  let s: MState = createState({ seed, pack, players: bots, maxRounds });
  let steps = 0;
  for (; steps < 5000 && s.pending.kind !== "over"; steps++) {
    const intent = botIntent(s, pack, skill, random)!;
    const next = reduce(s, { ...intent, by: actorId(s) } as MAction, pack);
    expect(next).not.toBe(s); // toda acción de bot debe ser válida
    const last = tilesFor(next.boardSize).length - 1;
    for (const p of next.players) {
      expect(p.pos).toBeGreaterThanOrEqual(0);
      expect(p.pos).toBeLessThanOrEqual(last);
    }
    s = next;
  }
  return { s, steps };
}

/** Estado con Ana parada en `pos` frente a una pregunta de casilla */
function onQuestion(pos: number) {
  let s = createState({ seed: 5, pack, players: [{ id: "a", name: "Ana" }, { id: "b", name: "Beto" }], boardSize: "medium" });
  s = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, pos } : p)) };
  s = { ...s, pending: { kind: "question", purpose: "tile", topic: null, qIndex: 0, order: [0, 1, 2, 3] } };
  const q = pack.questions[0];
  const right = q.type === "mcq" ? q.answer : 0;
  return { s, right };
}

describe("MediPolis (carrera)", () => {
  it("el tablero empieza en Ingreso y termina en el Alta", () => {
    expect(TILES[0].kind).toBe("start");
    expect(TILES[LAST].kind).toBe("goal");
    expect(TILES.filter((t) => t.kind === "question").length).toBeGreaterThan(12);
  });

  it("siempre termina con un ganador", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { s } = autoplay(seed);
      expect(s.pending.kind).toBe("over");
      if (s.pending.kind === "over" && s.pending.reason === "goal") {
        const winner = s.players.find((p) => p.id === (s.pending as { winnerId: string }).winnerId)!;
        expect(winner.pos).toBe(tilesFor(s.boardSize).length - 1);
      }
    }
  });

  it("es determinista con la misma semilla", () => {
    expect(autoplay(7).s).toEqual(autoplay(7).s);
  });

  it("ignora acciones de quien no tiene el turno", () => {
    const s = createState({ seed: 3, pack, players: bots });
    expect(reduce(s, { type: "roll", by: "b" }, pack)).toBe(s);
  });

  it("acertar deja al jugador en su casilla y pasa el turno", () => {
    const { s, right } = onQuestion(5);
    const after = reduce(reduce(s, { type: "answer", by: "a", index: right }, pack), { type: "continue", by: "a" }, pack);
    expect(after.players[0].pos).toBe(5);
    expect(after.pending.kind).toBe("roll");
    expect(actorId(after)).toBe("b");
  });

  it("fallar abre la ruleta y cada gajo aplica su efecto", () => {
    const { s, right } = onQuestion(12);
    const wrong = reduce(reduce(s, { type: "answer", by: "a", index: (right + 1) % 4 }, pack), { type: "continue", by: "a" }, pack);
    expect(wrong.pending.kind).toBe("wheel");
    expect(actorId(wrong)).toBe("a");

    WHEEL.forEach((w, slot) => {
      const spun: MState = { ...wrong, pending: { kind: "wheel", spin: 1, slot, back: 3 } };
      const out = reduce(spun, { type: "continue", by: "a" }, pack);
      const me = out.players[0];
      if (w.fx === "back") expect(me.pos).toBe(12 - w.v!);
      if (w.fx === "diceBack") expect(me.pos).toBe(9);
      if (w.fx === "skip") expect(me.skip).toBe(1);
      if (w.fx === "refuge") expect(me.pos).toBe(refugeBehind(12, boardOf(wrong)));
      if (w.fx === "swapLast") expect([me.pos, out.players[1].pos]).toEqual([0, 12]);
      if (w.fx === "safe") expect(me.pos).toBe(12);
      if (w.fx === "second") {
        expect(out.pending.kind).toBe("question");
        expect(actorId(out)).toBe("a");
      } else expect(actorId(out)).toBe("b");
    });
  });

  it("quien pierde turno se lo salta en la siguiente ronda", () => {
    const s = createState({ seed: 11, pack, players: [{ id: "a", name: "Ana" }, { id: "b", name: "Beto" }] });
    const skipB: MState = { ...s, players: s.players.map((p, i) => (i === 1 ? { ...p, skip: 1 } : p)), pending: { kind: "wheel", spin: 1, slot: WHEEL.findIndex((w) => w.fx === "safe") } };
    const out = reduce(skipB, { type: "continue", by: "a" }, pack);
    expect(actorId(out)).toBe("a");
    expect(out.players[1].skip).toBe(0);
  });

  it("tira 1 dado y quita perder turno de la ruleta con bots", () => {
    const s = createState({ seed: 7, pack, players: [{ id: "a", name: "Ana" }, ...bots] });
    const rolled = reduce(s, { type: "roll", by: "a" }, pack);
    expect(rolled.die).not.toBeNull();
    expect(rolled.die!.v).toBeGreaterThanOrEqual(1);
    expect(rolled.die!.v).toBeLessThanOrEqual(6);
    expect(activeWheel(s).some((w) => w.fx === "skip")).toBe(false);
  });
});

describe("variedad entre partidas", () => {
  const hema = PACKS.find((p) => p.id === "hematologia-basica")!;
  const players = [{ id: "a", name: "Ana" }, { id: "b", name: "Beto" }];

  it("cada partida baraja el tablero respetando las reglas", () => {
    const layouts = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      for (const boardSize of ["small", "medium", "large"] as const) {
        const s = createState({ seed, pack: hema, players, boardSize });
        const b = boardOf(s);
        const fixed = tilesFor(boardSize);
        const last = b.length - 1;
        expect(b.length).toBe(fixed.length);
        expect(b[0].kind).toBe("start");
        expect(b[last].kind).toBe("goal");
        const kinds = (t: typeof b) => t.map((x) => x.kind).sort().join();
        expect(kinds(b)).toBe(kinds(fixed));
        const specials = b.flatMap((t, i) => (t.kind !== "question" && i > 0 && i < last ? [i] : []));
        specials.forEach((i, k) => k && i - specials[k - 1] === 1 && expect(b[i].kind).not.toBe(b[i - 1].kind));
        expect(specials[0]).toBeGreaterThanOrEqual(3);
        if (boardSize === "large") layouts.add(b.map((t) => `${t.kind[0]}${t.group ?? ""}`).join(""));
      }
    }
    expect(layouts.size).toBeGreaterThan(50);
  });

  it("los temas de las casillas tienen al menos 4 preguntas", () => {
    const s = createState({ seed: 7, pack: hema, players });
    for (const topic of s.topics) {
      const n = hema.questions.filter((q) => q.type === "mcq" && q.topic === topic && q.difficulty >= 2).length;
      expect(n).toBeGreaterThanOrEqual(MIN_TOPIC_QUESTIONS);
    }
  });

  it("evita las preguntas que ya salieron en partidas anteriores", () => {
    const seen = hema.questions.slice(0, 30).map((q) => q.id);
    let s = createState({ seed: 3, pack: hema, players, avoid: seen });
    const asked: string[] = [];
    for (let i = 0; i < 400 && asked.length < 12 && s.pending.kind !== "over"; i++) {
      const by = actorId(s);
      const p = s.pending;
      if (p.kind === "question") {
        if (p.chosen === undefined) asked.push(hema.questions[p.qIndex].id);
        s = reduce(s, p.chosen === undefined ? { type: "answer", by, index: 0 } : { type: "continue", by }, hema);
      } else if (p.kind === "roll") s = reduce(s, { type: "roll", by }, hema);
      else if (p.kind === "wheel") s = reduce(s, p.slot === undefined ? { type: "spin", by } : { type: "continue", by }, hema);
    }
    expect(asked.length).toBeGreaterThan(5);
    expect(asked.filter((id) => seen.includes(id))).toEqual([]);
  });
});
