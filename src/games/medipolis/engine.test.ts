import { describe, expect, it } from "vitest";
import { PACKS } from "@/core/content/packs";
import { actorId, botIntent, createState, netWorth, reduce, rentOf, RULES, TILES, type MAction, type MState } from "./engine";

const pack = PACKS.find((p) => p.id === "anatomia-general")!;
const bots = [
  { id: "a", name: "Ana", bot: true },
  { id: "b", name: "Beto", bot: true },
  { id: "c", name: "Caro", bot: true }
];

/** Juega una partida completa solo con bots (azar con semilla para que sea reproducible) */
function autoplay(seed: number, maxRounds = 12, skill = 0.6) {
  let r = seed;
  const random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  let s: MState = createState({ seed, pack, players: bots, maxRounds });
  let steps = 0;
  for (; steps < 5000 && s.pending.kind !== "over"; steps++) {
    const intent = botIntent(s, pack, skill, random)!;
    const next = reduce(s, { ...intent, by: actorId(s) } as MAction, pack);
    expect(next).not.toBe(s); // toda acción de bot debe ser válida
    s = next;
  }
  return { s, steps };
}

describe("MediPolis", () => {
  it("asigna un tema del pack a cada ala", () => {
    const s = createState({ seed: 1, pack, players: bots });
    const topics = new Set(pack.questions.map((q) => q.topic));
    expect(s.topics).toHaveLength(8);
    for (const t of s.topics) expect(topics.has(t)).toBe(true);
  });

  it("siempre termina con un ganador y sin saldos negativos", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { s } = autoplay(seed);
      expect(s.pending.kind).toBe("over");
      for (const p of s.players) expect(p.cash).toBeGreaterThanOrEqual(0);
      if (s.pending.kind === "over") {
        const winner = s.players.find((p) => p.id === (s.pending as { winnerId: string }).winnerId)!;
        expect(winner.out).toBe(false);
        for (const p of s.players) if (!p.out) expect(netWorth(s, winner)).toBeGreaterThanOrEqual(netWorth(s, p));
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

  it("comprar exige acertar la pregunta", () => {
    let s = createState({ seed: 5, pack, players: [{ id: "a", name: "Ana" }, { id: "b", name: "Beto" }] });
    // fuerza a Ana sobre la primera propiedad con una oferta pendiente
    s = { ...s, pending: { kind: "buy", tile: 1 }, players: s.players.map((p, i) => (i === 0 ? { ...p, pos: 1 } : p)) };
    s = reduce(s, { type: "accept", by: "a" }, pack);
    expect(s.pending.kind).toBe("question");
    const q = s.pending.kind === "question" ? s.pending : null!;
    const correct = pack.questions[q.qIndex];
    const right = correct.type === "mcq" ? q.order.indexOf(correct.answer) : 0;
    const wrongState = reduce(reduce(s, { type: "answer", by: "a", index: (right + 1) % q.order.length }, pack), { type: "continue", by: "a" }, pack);
    expect(wrongState.owned[1]).toBeUndefined();
    const rightState = reduce(reduce(s, { type: "answer", by: "a", index: right }, pack), { type: "continue", by: "a" }, pack);
    expect(rightState.owned[1]?.owner).toBe("a");
    expect(rightState.players[0].cash).toBe(RULES.startCash - 60);
  });

  it("el alquiler se duplica al completar un ala", () => {
    const s = createState({ seed: 9, pack, players: bots });
    const one = { ...s, owned: { 1: { owner: "a", level: 0 } } };
    const both = { ...s, owned: { 1: { owner: "a", level: 0 }, 2: { owner: "a", level: 0 } } };
    expect(rentOf(both, 1)).toBe(rentOf(one, 1) * 2);
    expect(TILES[1].group).toBe(TILES[2].group);
  });
});
