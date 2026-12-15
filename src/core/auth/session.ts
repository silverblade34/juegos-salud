import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/core/backend";
import { useProfile } from "@/core/identity/profile";

/**
 * Sesión de la cuenta.
 * - Con Supabase: "Continuar con Google" (OAuth). El servidor crea el perfil y regala los
 *   créditos de bienvenida la primera vez (trigger en supabase/migrations/0003).
 * - Sin Supabase (modo local/demo): una cuenta simulada en este navegador, para poder
 *   probar el flujo completo sin backend.
 */
export interface Account {
  id: string;
  name: string;
  email: string | null;
  avatar: string | null;
  provider: "google" | "guest" | "demo";
}

type Status = "loading" | "signed-out" | "signed-in";

interface SessionState {
  status: Status;
  account: Account | null;
  /** Solo modo demo: cuenta guardada en el navegador */
  demo: Account | null;
}

export const useSession = create<SessionState>()(
  persist((): SessionState => ({ status: "loading", account: null, demo: null }), {
    name: "saludplay.session.v1",
    partialize: (s) => ({ demo: s.demo })
  })
);

export const isSignedIn = () => useSession.getState().status === "signed-in";

const fromSupabase = (s: Session): Account => {
  const m = s.user.user_metadata ?? {};
  const guest = !!s.user.is_anonymous;
  return {
    id: s.user.id,
    name: guest ? "Invitado" : (m.full_name || m.name || s.user.email?.split("@")[0] || "Estudiante") as string,
    email: guest ? null : (s.user.email ?? null),
    avatar: guest ? null : ((m.avatar_url || m.picture || null) as string | null),
    provider: guest ? "guest" : "google"
  };
};

function apply(account: Account | null) {
  useSession.setState({ status: account ? "signed-in" : "signed-out", account });
  if (account) {
    // el perfil local (nombre en salas, carrera) toma la identidad de la cuenta
    const p = useProfile.getState();
    useProfile.setState({ id: account.id });
    if (!p.name) p.setName(account.name.split(" ")[0]);
  }
}

let started = false;
/** Arranca la escucha de la sesión (una vez, al iniciar la app) */
export function initSession() {
  if (started) return;
  started = true;
  if (!supabase) {
    apply(useSession.getState().demo ?? signInDemo("Invitado"));
    return;
  }
  const sb = supabase;
  sb.auth.getSession().then(async ({ data }) => {
    if (data.session) {
      apply(fromSupabase(data.session));
      return;
    }
    const { data: anon, error } = await sb.auth.signInAnonymously();
    if (!error && anon.session) apply(fromSupabase(anon.session));
    else apply(useSession.getState().demo ?? signInDemo("Invitado"));
  });
  sb.auth.onAuthStateChange((event, s) => {
    if (s) apply(fromSupabase(s));
    else if (event === "SIGNED_OUT") apply(null);
  });
}

/** Inicia sesión con Google. Al volver de Google se regresa a `returnTo`. */
export async function signInWithGoogle(returnTo = location.pathname + location.search) {
  if (!supabase) throw new Error("Configura Supabase para entrar con Google.");
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: location.origin + returnTo, queryParams: { prompt: "select_account" } }
  });
  if (error) throw error;
}

/** Modo demo (sin backend): crea una cuenta local y regala los créditos de bienvenida */
export function signInDemo(name = "Estudiante demo") {
  const account: Account = { id: crypto.randomUUID(), name, email: null, avatar: null, provider: "demo" };
  useSession.setState({ demo: account });
  apply(account);
  return account;
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
  useSession.setState({ demo: null });
  apply(null);
}
