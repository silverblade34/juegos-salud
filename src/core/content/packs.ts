import { Pack, type CareerId } from "./schema";

/** Packs curados que viven en el repo. Los packs de usuarios (generados desde PDF)
 *  vendrán de Supabase y pasan por el mismo esquema. */
const modules = import.meta.glob<{ default: unknown }>("../../content/packs/*.json", { eager: true });

export const PACKS: Pack[] = Object.entries(modules).map(([path, mod]) => {
  const parsed = Pack.safeParse(mod.default);
  if (!parsed.success) {
    throw new Error(`Pack inválido en ${path}: ${parsed.error.message}`);
  }
  return parsed.data;
});

export const getPack = (id: string) => PACKS.find((p) => p.id === id);
export const packsForCareer = (career: CareerId | null) =>
  career ? PACKS.filter((p) => p.careers.includes(career)) : PACKS;
