import { describe, expect, it } from "vitest";
import { PACKS } from "@/core/content/packs";

const visualQs = PACKS.flatMap((p) => p.questions).flatMap((q) => (q.type === "mcq" && q.visual ? [q] : []));

describe("preguntas visuales de MediPolis", () => {
  it("hay al menos una pregunta de cada mecánica", () => {
    const kinds = new Set(visualQs.map((q) => q.visual!.kind));
    for (const k of ["tubes", "smear", "lab-panel", "sample-check", "hotspot", "order", "multi"]) expect(kinds.has(k as never), k).toBe(true);
  });

  it("las respuestas son índices válidos", () => {
    for (const q of visualQs) {
      expect(q.answer, q.id).toBeLessThan(q.options.length);
      const v = q.visual!;
      if (v.kind === "multi") {
        expect(new Set(v.answers).size, q.id).toBe(v.answers.length);
        expect(v.answers.length, q.id).toBeLessThan(q.options.length);
        for (const a of v.answers) expect(a, q.id).toBeLessThan(q.options.length);
        expect(v.answers, q.id).toContain(q.answer);
      }
      // el esquema solo tiene 4 zonas clicables por diagrama
      if (v.kind === "hotspot") expect(q.options.length, q.id).toBeLessThanOrEqual(4);
    }
  });
});
