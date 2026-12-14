import { describe, expect, it } from "vitest";
import { SPECIMENS, getSpecimen } from "@/features/histology/specimens";
import { ALL_CASES } from "./cases";

describe("contenido del microscopio", () => {
  it("ids de muestras únicos", () => {
    const ids = SPECIMENS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("cada muestra tiene al menos una carrera", () => {
    for (const s of SPECIMENS) expect(s.careers.length, s.id).toBeGreaterThan(0);
  });

  it("los casos clínicos usan muestras existentes y respuestas válidas", () => {
    for (const c of ALL_CASES) {
      for (const sl of c.slides) expect(getSpecimen(sl.specimenId), `${c.id} → ${sl.specimenId}`).toBeTruthy();
      expect(c.options[c.answer], c.id).toBeTruthy();
    }
  });
});
