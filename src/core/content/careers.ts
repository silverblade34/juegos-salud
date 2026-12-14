import type { CareerId } from "./schema";

export const CAREERS: { id: CareerId; label: string }[] = [
  { id: "medicina", label: "Medicina" },
  { id: "enfermeria", label: "Enfermería" },
  { id: "tecnologia-medica", label: "Tecnología Médica" },
  { id: "laboratorio-clinico", label: "Laboratorio Clínico" },
  { id: "obstetricia", label: "Obstetricia" },
  { id: "odontologia", label: "Odontología" },
  { id: "farmacia", label: "Farmacia y Bioquímica" },
  { id: "nutricion", label: "Nutrición" },
  { id: "terapia-fisica", label: "Terapia Física" },
  { id: "psicologia", label: "Psicología" },
  { id: "biologia", label: "Biología" },
  { id: "veterinaria", label: "Medicina Veterinaria" }
];

export const careerLabel = (id: CareerId) => CAREERS.find((c) => c.id === id)?.label ?? id;
