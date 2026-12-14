import { describe, expect, it } from "vitest";
import { CASES, EXAMS, TREATMENTS, getCase } from "./cases";
import { actorId, createState, keysOf, reduce, type GAction, type GIntent, type GState } from "./engine";

const solo = [{ id: "a", name: "Ana" }];
const act = (s: GState, a: GIntent) => reduce(s, { ...a, by: actorId(s) } as GAction);

/** Juega un caso de forma óptima: exámenes requeridos, luego claves, luego diagnóstico */
function solve(caseId: string) {
  let s = createState({ seed: 1, players: solo, caseIds: [caseId], realtime: false });
  s = act(s, { type: "start" });
  const c = getCase(caseId);
  const seen = new Set<string>();
  for (const [id, t] of Object.entries(c.treatments)) {
    if (t.effect !== "key" || seen.has(t.key ?? id)) continue;
    seen.add(t.key ?? id);
    if (t.requires && !s.patient.exams.includes(t.requires)) s = act(s, { type: "exam", id: t.requires });
    s = act(s, { type: "treat", id });
  }
  return act(s, { type: "diagnose", index: s.patient.dxOptions.indexOf(c.diagnosis.correct) });
}

describe("contenido de Guardia", () => {
  it("todos los exámenes y tratamientos de los casos existen en el catálogo", () => {
    const exams = new Set(EXAMS.map((e) => e.id));
    const treatments = new Set(TREATMENTS.map((t) => t.id));
    for (const c of CASES) {
      for (const id of Object.keys(c.results)) expect(exams.has(id), `${c.id}: examen ${id}`).toBe(true);
      for (const [id, t] of Object.entries(c.treatments)) {
        expect(treatments.has(id), `${c.id}: tratamiento ${id}`).toBe(true);
        if (t.requires) expect(exams.has(t.requires), `${c.id}: requisito ${t.requires}`).toBe(true);
      }
      expect(keysOf(c).length, `${c.id} sin tratamiento clave`).toBeGreaterThan(0);
      expect(c.diagnosis.wrong).toHaveLength(3);
    }
    expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
  });

  it("cada caso se puede ganar jugando bien", () => {
    for (const c of CASES) {
      const s = solve(c.id);
      expect(s.patient.status, c.id).toBe("saved");
      expect(s.results[0].stars, c.id).toBe(3);
    }
  });
});

describe("motor de Guardia", () => {
  it("si no se trata, el paciente se pierde con el reloj en tiempo real", () => {
    let s = act(createState({ seed: 2, players: solo, caseIds: ["anafilaxia"] }), { type: "start" });
    for (let i = 0; i < 80 && s.phase === "active"; i++) s = act(s, { type: "tick" });
    expect(s.patient.status).toBe("lost");
    expect(s.results[0].score).toBe(0);
  });

  it("un tratamiento clave sin su examen previo cuenta como dañino y no cubre la clave", () => {
    let s = act(createState({ seed: 3, players: solo, caseIds: ["acv"], realtime: false }), { type: "start" });
    const before = s.patient.stability;
    s = act(s, { type: "treat", id: "trombolisis" });
    expect(s.patient.harmful).toBe(1);
    expect(s.patient.covered).toHaveLength(0);
    expect(s.patient.stability).toBeLessThan(before);
  });

  it("las alternativas clave (misma `key`) se cubren con una sola", () => {
    let s = act(createState({ seed: 4, players: solo, caseIds: ["iam-inferior"], realtime: false }), { type: "start" });
    s = act(s, { type: "exam", id: "ecg" });
    s = act(s, { type: "treat", id: "trombolisis" });
    s = act(s, { type: "treat", id: "aspirina" });
    expect(s.patient.covered.sort()).toEqual(["aspirina", "reperfusion"]);
  });

  it("el examen físico revela hallazgos del caso y consume 1 minuto", () => {
    let s = act(createState({ seed: 7, players: solo, caseIds: ["neumotorax"], realtime: false }), { type: "start" });
    s = act(s, { type: "explore", region: "torax" });
    expect(s.patient.minutes).toBe(1);
    expect(s.patient.events[0].text).toContain("sin murmullo");
    expect(s.patient.events[0].ref).toBe("explore:torax");
    expect(act(s, { type: "explore", region: "torax" })).toBe(s); // no se repite
  });

  it("en cooperativo rota el turno y bloquea a quien no le toca", () => {
    const players = [{ id: "a", name: "Ana" }, { id: "b", name: "Beto" }];
    let s = reduce(createState({ seed: 5, players, caseIds: ["asma"], realtime: false }), { type: "start", by: "b" });
    expect(reduce(s, { type: "exam", by: "b", id: "gases" })).toBe(s);
    s = reduce(s, { type: "exam", by: "a", id: "gases" });
    expect(actorId(s)).toBe("b");
  });

  it("recorre toda la guardia y termina", () => {
    let s = createState({ seed: 6, players: solo, count: 3, realtime: false });
    for (let i = 0; i < 3; i++) {
      const c = getCase(s.patient.caseId);
      s = act(s, { type: "start" });
      s = act(s, { type: "diagnose", index: s.patient.dxOptions.indexOf(c.diagnosis.correct) });
      // sin tratar, los exámenes largos consumen la hora y el caso termina
      for (const id of ["hemograma", "electrolitos", "coagulacion", "troponina", "funcion_hepatica", "orina", "rx_torax", "tac_cerebral"]) if (s.phase === "active") s = act(s, { type: "exam", id });
      expect(s.phase).toBe("debrief");
      s = act(s, { type: "next" });
    }
    expect(s.phase).toBe("over");
    expect(s.results).toHaveLength(3);
  });
});
