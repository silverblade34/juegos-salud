import { describe, expect, it } from "vitest";
import { Rng } from "@/core/rng";
import { BONES, SKULL_PARTS } from "./bones";
import { ALL_CARDS, buildReview, cardPool, optionsFor } from "./deck";
import { DAY, review, type CardState } from "./srs";

describe("repetición espaciada", () => {
  it("los aciertos alargan el intervalo y un fallo lo reinicia", () => {
    let s = review(undefined, 2, 0);
    expect(s.ivl).toBe(1);
    s = review(s, 2, DAY);
    expect(s.ivl).toBe(3);
    s = review(s, 2, 4 * DAY);
    expect(s.ivl).toBeGreaterThan(3);
    const ivl = s.ivl;
    s = review(s, 0, 20 * DAY);
    expect(s.ivl).toBe(0);
    expect(s.lapses).toBe(1);
    expect(s.due - 20 * DAY).toBeLessThan(DAY);
    expect(review(s, 3, 21 * DAY).ivl).toBeLessThan(ivl);
  });

  it("la facilidad nunca baja de 1.3", () => {
    let s: CardState | undefined;
    for (let i = 0; i < 20; i++) s = review(s, 0, i);
    expect(s!.ease).toBeGreaterThanOrEqual(1.3);
  });
});

describe("contenido de Osteo Cards", () => {
  it("todos los accidentes tienen posición", () => {
    for (const b of BONES) for (const l of b.landmarks) expect(l.pos, `${b.id}:${l.id}`).toBeTruthy();
  });

  it("ids de tarjetas únicos y cada hueso del cráneo es una malla conocida", () => {
    expect(new Set(ALL_CARDS.map((c) => c.id)).size).toBe(ALL_CARDS.length);
    expect(new Set(SKULL_PARTS.map((p) => p.mesh)).size).toBe(SKULL_PARTS.length);
  });

  it("las alternativas incluyen la respuesta correcta y no se repiten", () => {
    const rng = new Rng(7);
    for (const c of ALL_CARDS.filter((c) => c.kind !== "side" && c.kind !== "tap" && c.kind !== "skulltap")) {
      const { options, answer } = optionsFor(c, rng);
      expect(answer, c.id).toBeGreaterThanOrEqual(0);
      expect(new Set(options).size, c.id).toBe(options.length);
    }
  });

  it("el repaso prioriza lo vencido y limita las nuevas", () => {
    const pool = cardPool({ career: null, region: null, level: 0 });
    const now = 100 * DAY;
    const states: Record<string, CardState> = {};
    for (const c of pool.slice(0, 5)) states[c.id] = { due: now - DAY, ivl: 3, ease: 2.4, reps: 2, lapses: 0, last: now - 4 * DAY };
    for (const c of pool.slice(5, 10)) states[c.id] = { due: now + 5 * DAY, ivl: 6, ease: 2.4, reps: 3, lapses: 0, last: now };
    const session = buildReview(pool, states, now, new Rng(1), { max: 20, newLimit: 8 });
    expect(session.length).toBe(13);
    expect(session.filter((c) => states[c.id]?.due <= now).length).toBe(5);
    expect(session.some((c) => states[c.id]?.due > now)).toBe(false);
  });

  it("odontología solo ve cráneo y cara", () => {
    expect(cardPool({ career: "odontologia", region: null, level: 0 }).every((c) => c.region === "craneo")).toBe(true);
  });
});

describe("regiones armadas", () => {
  it("cada malla del GLB tiene nombre y explicación", async () => {
    const fs = await import("node:fs");
    const { ASSEMBLIES } = await import("./assemblies");
    const { BONES } = await import("./bones");
    for (const a of ASSEMBLIES) {
      const b = fs.readFileSync(`public/models/huesos/${a.file}.glb`);
      const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8")) as { nodes: { name: string }[] };
      const names = json.nodes.map((n) => n.name).sort();
      expect(names).toEqual(Object.keys(a.parts).sort());
      for (const p of Object.values(a.parts)) {
        expect(p.name && p.info).toBeTruthy();
        if (p.bone) expect(BONES.some((x) => x.id === p.bone)).toBe(true);
      }
    }
  });
});
