import { z } from "zod";

/** Carreras soportadas. Agregar una carrera = agregar un id aquí y su etiqueta en careers.ts */
export const CareerId = z.enum([
  "medicina",
  "enfermeria",
  "obstetricia",
  "odontologia",
  "farmacia",
  "nutricion",
  "tecnologia-medica",
  "psicologia",
  "terapia-fisica",
  "laboratorio-clinico",
  "biologia",
  "veterinaria"
]);
export type CareerId = z.infer<typeof CareerId>;

const Base = z.object({
  id: z.string(),
  topic: z.string(),
  difficulty: z.number().int().min(1).max(5).default(2),
  explanation: z.string().default(""),
  source: z.string().optional(),
  review: z.enum(["draft", "ai", "verified"]).default("verified")
});

export const QuestionVisual = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tubes") }),
  z.object({
    kind: z.literal("smear"),
    specimen: z.enum(["neutrophil", "eosinophil", "sickle", "platelet-clump", "rouleaux", "basophil"])
  }),
  z.object({
    kind: z.literal("lab-panel"),
    items: z
      .array(
        z.object({
          label: z.string(),
          value: z.string(),
          unit: z.string().default(""),
          ref: z.string(),
          flag: z.enum(["low", "normal", "high"])
        })
      )
      .min(2)
      .max(6)
  }),
  z.object({
    kind: z.literal("sample-check"),
    issue: z.enum(["hemolyzed", "lipemic", "underfilled", "clotted", "unlabeled", "icteric"])
  }),
  z.object({
    kind: z.literal("hotspot"),
    diagram: z.enum(["arm-vein", "finger-capillary", "heel-neonatal"])
  }),
  z.object({
    kind: z.literal("order"),
    steps: z.array(z.string()).min(3).max(5)
  }),
  z.object({
    kind: z.literal("multi"),
    answers: z.array(z.number().int().min(0)).min(2).max(4)
  })
]);
export type QuestionVisual = z.infer<typeof QuestionVisual>;

export const McqQuestion = Base.extend({
  type: z.literal("mcq"),
  prompt: z.string(),
  options: z.array(z.string()).min(2).max(6),
  answer: z.number().int().min(0),
  visual: QuestionVisual.optional()
});

export const TrueFalseQuestion = Base.extend({
  type: z.literal("true_false"),
  prompt: z.string(),
  answer: z.boolean()
});

/** Identificar una muestra/estructura. `subject` apunta a un recurso visual
 *  (espécimen de microscopio, modelo 3D, imagen) por id. */
export const IdentifyQuestion = Base.extend({
  type: z.literal("identify"),
  prompt: z.string(),
  subject: z.object({ kind: z.enum(["specimen", "model3d", "image"]), ref: z.string() }),
  options: z.array(z.string()).min(2).max(6),
  answer: z.number().int().min(0)
});

export const Question = z.discriminatedUnion("type", [McqQuestion, TrueFalseQuestion, IdentifyQuestion]);
export type Question = z.infer<typeof Question>;

export const Pack = z.object({
  id: z.string(),
  title: z.string(),
  subject: z.string(),
  description: z.string(),
  careers: z.array(CareerId).min(1),
  language: z.string().default("es"),
  version: z.number().int().default(1),
  author: z.string().default("SaludPlay"),
  visibility: z.enum(["public", "unlisted", "private", "class"]).default("public"),
  questions: z.array(Question).min(1)
});
export type Pack = z.infer<typeof Pack>;
