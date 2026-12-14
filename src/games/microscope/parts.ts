import type { Magnification } from "@/features/histology/OcularView";

/** Piezas graduables del microscopio y objetivos (sin dependencias de three). */
export type PartId = "ocular" | "revolver" | "macro" | "micro" | "luz";

export const PARTS: { id: PartId; label: string; short: string; hint: string }[] = [
  { id: "ocular", label: "Oculares", short: "Ocular", hint: "Mira la muestra a través del lente." },
  { id: "revolver", label: "Revólver portaobjetivos", short: "Revólver", hint: "Gíralo para cambiar de objetivo: 10x, 40x o 100x." },
  { id: "macro", label: "Tornillo macrométrico", short: "Macro", hint: "Sube o baja la platina rápido para encontrar la imagen." },
  { id: "micro", label: "Tornillo micrométrico", short: "Micro", hint: "Ajuste fino del enfoque, sobre todo en 40x y 100x." },
  { id: "luz", label: "Regulador de intensidad", short: "Luz", hint: "Controla el brillo de la lámpara." }
];

export const OBJECTIVES: { mag: Magnification; band: string; len: number }[] = [
  { mag: 10, band: "#facc15", len: 0.3 },
  { mag: 40, band: "#38bdf8", len: 0.36 },
  { mag: 100, band: "#f8fafc", len: 0.4 }
];

