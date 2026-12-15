import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CareerId } from "@/core/content/schema";

/** Perfil local. Con Supabase configurado, `id` pasa a ser el user id de Auth
 *  (los invitados usan sign-in anónimo y pueden convertirse en cuenta real). */
interface ProfileState {
  id: string;
  name: string;
  char: number;
  career: CareerId | null;
  setName: (name: string) => void;
  setChar: (char: number) => void;
  setCareer: (c: CareerId | null) => void;
}

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      id: crypto.randomUUID(),
      name: "",
      char: 0,
      career: null,
      setName: (name) => set({ name: name.trim().slice(0, 24) }),
      setChar: (char) => set({ char }),
      setCareer: (career) => set({ career })
    }),
    { name: "saludplay.profile.v1" }
  )
);
