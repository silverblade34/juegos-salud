import type { Rng } from "@/core/rng";
import type { CareerId } from "@/core/content/schema";

export type SpecimenArea = "hematologia" | "parasitologia" | "uroanalisis" | "microbiologia" | "histologia" | "citologia";

export const AREAS: { id: SpecimenArea; label: string }[] = [
  { id: "hematologia", label: "Hematología" },
  { id: "parasitologia", label: "Parasitología" },
  { id: "uroanalisis", label: "Uroanálisis" },
  { id: "microbiologia", label: "Microbiología" },
  { id: "histologia", label: "Histología" },
  { id: "citologia", label: "Citología" }
];

export const areaLabel = (a: SpecimenArea) => AREAS.find((x) => x.id === a)!.label;

export interface Specimen {
  id: string;
  name: string;
  area: SpecimenArea;
  /** Técnica / tinción, ej. "Wright", "Gram", "H&E", "Sedimento sin tinción" */
  stain: string;
  /** Pista corta para reconocerla */
  hint: string;
  /** Explicación que se muestra después de responder */
  explanation: string;
  /** Color de la mancha en el portaobjetos 3D */
  slideTint: string;
  /** Aumento mínimo recomendado para reconocerla */
  minMag: 10 | 40 | 100;
  /** Carreras para las que esta muestra es relevante */
  careers: CareerId[];
  /** Dificultad 1 (básica) a 3 (avanzada) */
  level: 1 | 2 | 3;
  draw: (ctx: CanvasRenderingContext2D, rng: Rng) => void;
}
