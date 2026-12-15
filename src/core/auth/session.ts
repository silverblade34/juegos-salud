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
  const fallback = guest ? "Invitado" : "Estudiante";
  return {
    id: s.user.id,
    name: (m.full_name || m.name || s.user.email?.split("@")[0] || fallback) as string,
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
const RESET_KEY = "saludplay.session_v2";
/** Arranca la escucha de la sesión (una vez, al iniciar la app) */
export function initSession() {
  if (started) return;
  started = true;
  const needsReset = !localStorage.getItem(RESET_KEY);
  if (needsReset) {
    localStorage.setItem(RESET_KEY, "1");
    useSession.setState({ demo: null });
  }
  if (!supabase) {
    apply(needsReset ? null : useSession.getState().demo);
    return;
  }
  const sb = supabase;
  (async () => {
    if (needsReset) await sb.auth.signOut();
    const { data } = await sb.auth.getSession();
    apply(data.session ? fromSupabase(data.session) : null);
  })();
  sb.auth.onAuthStateChange((_e, s) => apply(s ? fromSupabase(s) : null));
}

/** Entra como invitado con apodo + sufijo aleatorio (recién al empezar a jugar o crear sala) */
export async function signInAsGuest(nickname: string): Promise<Account> {
  const clean = nickname.trim().slice(0, 18) || "Invitado";
  const tag = String(1000 + Math.floor(Math.random() * 9000));
  const guestName = `${clean}#${tag}`;
  useProfile.getState().setName(guestName);
  if (!supabase) return signInDemo(guestName);
  const { data, error } = await supabase.auth.signInAnonymously({
    options: { data: { full_name: guestName, name: guestName } }
  });
  if (!error && data.session) {
    const acc = fromSupabase(data.session);
    apply(acc);
    return acc;
  }
  return signInDemo(guestName);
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
