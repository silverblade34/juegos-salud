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
const useTabIdentity = create<{ id: string; name: string; setName: (n: string) => void }>()(
  persist((set) => ({ id: crypto.randomUUID(), name: "", setName: (name) => set({ name: name.trim().slice(0, 24) }) }), {
    name: "saludplay.tab-identity",
    storage: createJSONStorage(() => sessionStorage)
  })
);

export function useRoomIdentity() {
  const profile = useProfile();
  const tab = useTabIdentity();
  if (isOnlineBackend) return { id: profile.id, name: profile.name, setName: profile.setName };
  return {
    id: tab.id,
    name: tab.name,
    setName: (n: string) => {
      tab.setName(n);
      if (!profile.name) profile.setName(n);
    }
  };
}
