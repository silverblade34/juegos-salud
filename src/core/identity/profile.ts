import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CareerId } from "@/core/content/schema";

/** Perfil local. Con Supabase configurado, `id` pasa a ser el user id de Auth
 *  (los invitados usan sign-in anónimo y pueden convertirse en cuenta real). */
interface ProfileState {
  id: string;
  name: string;
  career: CareerId | null;
  setName: (name: string) => void;
  setCareer: (c: CareerId | null) => void;
}

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      id: crypto.randomUUID(),
      name: "",
      career: null,
      setName: (name) => set({ name: name.trim().slice(0, 24) }),
      setCareer: (career) => set({ career })
    }),
    { name: "saludplay.profile.v1" }
  )
);
