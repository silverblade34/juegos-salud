import { describe, expect, it } from "vitest";
import { REVEAL_MS, TURN_GRACE_MS, TURN_MS, createDuel, duelReduce, duelScores, duelTick, duelWinner, type DuelState } from "./duel";

const P = [{ id: "host", name: "Ana" }, { id: "guest", name: "Luis" }];
const rounds = Array.from({ length: 4 }, (_, i) => ({ cardId: `c${i}`, mirror: false, options: ["a", "b"], answer: 0 }));
const judge = (r: { answer: number }, a: { choice?: number }) => a.choice === r.answer;

function play(s: DuelState, by: string, choice: number, ms: number, now = 0) {
  s = duelReduce(s, { type: "answer", by, turn: s.turn, choice, ms }, judge, now);
  return duelReduce(s, { type: "next", turn: s.turn }, judge, now);
}

describe("duelo online", () => {
  it("alterna turnos empezando por el anfitrión", () => {
    const s = createDuel("d", P, rounds, 0);
    expect(s.rounds.map((r) => r.player)).toEqual([0, 1, 0, 1]);
  });

  it("ignora respuestas fuera de turno o duplicadas", () => {
    const s = createDuel("d", P, rounds, 0);
    expect(duelReduce(s, { type: "answer", by: "guest", turn: 0, choice: 0, ms: 100 }, judge, 0)).toBe(s);
    const a = duelReduce(s, { type: "answer", by: "host", turn: 0, choice: 0, ms: 100 }, judge, 0);
    expect(a.phase).toBe("reveal");
    expect(duelReduce(a, { type: "answer", by: "host", turn: 0, choice: 1, ms: 100 }, judge, 0)).toBe(a);
    expect(duelReduce(a, { type: "next", turn: 3 }, judge, 0)).toBe(a);
  });

  it("gana quien acierta más y, a igualdad, quien tarda menos", () => {
    let s = createDuel("d", P, rounds, 0);
    s = play(s, "host", 0, 4000);
    s = play(s, "guest", 0, 2000);
    s = play(s, "host", 1, 3000);
    s = play(s, "guest", 1, 9000);
    expect(s.phase).toBe("done");
    const [a, b] = duelScores(s);
    expect([a.correct, b.correct]).toEqual([1, 1]);
    expect([a.ms, b.ms]).toEqual([7000, 11000]);
    expect(duelWinner(s)).toBe(0);
  });

  it("el tiempo se limita al del turno y el anfitrión vence turnos colgados", () => {
    let s = createDuel("d", P, rounds, 0);
    expect(duelTick(s, TURN_MS)).toBeNull();
    const t = duelTick(s, TURN_MS + TURN_GRACE_MS + 1)!;
    s = duelReduce(s, t, judge, TURN_MS + TURN_GRACE_MS + 1);
    expect(s.results[0]).toMatchObject({ correct: false, ms: TURN_MS, timedOut: true });
    const n = duelTick(s, s.phaseAt + REVEAL_MS + 1)!;
    expect(n.type).toBe("next");
    s = duelReduce(s, n, judge, 0);
    expect(s).toMatchObject({ phase: "turn", turn: 1 });
    s = duelReduce(duelReduce(createDuel("d", P, rounds, 0), { type: "answer", by: "host", turn: 0, choice: 0, ms: 999_999 }, judge, 0), { type: "next", turn: 0 }, judge, 0);
    expect(s.results[0].ms).toBe(TURN_MS);
  });
});
