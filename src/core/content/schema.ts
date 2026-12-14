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

export const McqQuestion = Base.extend({
  type: z.literal("mcq"),
  prompt: z.string(),
  options: z.array(z.string()).min(2).max(6),
  answer: z.number().int().min(0)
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
