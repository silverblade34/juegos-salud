import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { isOnlineBackend } from "@/core/backend";
import { useProfile } from "./profile";

/**
 * Identidad con la que se entra a una sala.
 * - Con backend: el perfil de la cuenta (o el invitado anónimo de Supabase).
 * - En modo local: una identidad por pestaña (sessionStorage), para poder probar
 *   varios jugadores abriendo el link en otras pestañas del mismo navegador.
 */
const useTabIdentity = create<{ id: string; name: string; char: number; setName: (n: string) => void; setChar: (c: number) => void }>()(
  persist(
    (set) => ({
      id: crypto.randomUUID(),
      name: "",
      char: 0,
      setName: (name) => set({ name: name.trim().slice(0, 24) }),
      setChar: (char) => set({ char })
    }),
    {
      name: "saludplay.tab-identity",
      storage: createJSONStorage(() => sessionStorage)
    }
  )
);

export function useRoomIdentity() {
  const profile = useProfile();
  const tab = useTabIdentity();
  if (isOnlineBackend) return { id: profile.id, name: profile.name, char: profile.char, setName: profile.setName, setChar: profile.setChar };
  return {
    id: tab.id,
    name: tab.name,
    char: tab.char,
    setName: (n: string) => {
      tab.setName(n);
      if (!profile.name) profile.setName(n);
    },
    setChar: (char: number) => {
      tab.setChar(char);
      profile.setChar(char);
    }
  };
}
