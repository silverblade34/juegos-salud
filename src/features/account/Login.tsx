import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Coins, Gift, Sparkles } from "lucide-react";
import { supabase } from "@/core/backend";
import { signInDemo, signInWithGoogle, useSession } from "@/core/auth/session";
import { PRICES } from "@/core/billing/pricing";
import { Mascot } from "@/ui/mascot/Mascot";
import { FunLoader } from "@/ui/mascot/FunLoader";
import { Modal } from "@/ui/Modal";
import "./account.css";

/** Logo oficial de Google para el botón "Continuar con Google" */
function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Tarjeta de acceso: mascota, beneficios y botón de Google (o modo demo sin backend) */
export function LoginPanel({ title = "Entra para jugar", reason }: { title?: string; reason?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const google = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      // el navegador se va a Google; si vuelve aquí es porque algo falló
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="login">
      <div className="login__hero">
        <div className="login__bubble">¡Hola! Soy Pulsito 💓</div>
        <Mascot mood="wave" size={120} />
      </div>
      <h2>{title}</h2>
      <p className="muted">{reason ?? "Crea tu cuenta en un toque y guarda tu progreso y tus créditos en cualquier dispositivo."}</p>
      <ul className="login__perks">
        <li>
          <Gift size={16} />
          <span>
            <strong>{PRICES.welcomeCredits} créditos de regalo</strong> al crear tu cuenta
          </span>
        </li>
        <li>
          <Sparkles size={16} />
          <span>
            <strong>+{PRICES.dailyBonus} créditos</strong> cada día que entras
          </span>
        </li>
        <li>
          <Coins size={16} />
          <span>Recarga cuando quieras con Yape o tarjeta</span>
        </li>
      </ul>
      {supabase ? (
        <button className="google-btn" onClick={google} disabled={busy}>
          <GoogleG />
          <span>{busy ? "Abriendo Google…" : "Continuar con Google"}</span>
        </button>
      ) : (
        <>
          <button className="google-btn" onClick={() => signInDemo()}>
            <Mascot mood="idle" size={22} title="" />
            <span>Entrar en modo demo</span>
          </button>
          <p className="subtle login__note">
            Modo demo: falta configurar Supabase, así que la cuenta y los créditos se guardan solo en este navegador.
          </p>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <p className="subtle login__legal">Solo usamos tu nombre, correo y foto de Google para tu perfil.</p>
    </div>
  );
}

/** Muestra el acceso si no hay sesión; si la hay, el contenido */
export function RequireAuth({ children, reason }: { children: ReactNode; reason?: string }) {
  const status = useSession((s) => s.status);
  if (status === "loading") return <FunLoader full />;
  if (status === "signed-out")
    return (
      <div className="login-page">
        <Link to="/" className="login-back">
          <ArrowLeft size={16} /> Volver a los juegos
        </Link>
        <LoginPanel reason={reason} />
      </div>
    );
  return <>{children}</>;
}

export function LoginModal({ onClose, reason }: { onClose: () => void; reason?: string }) {
  return (
    <Modal onClose={onClose}>
      <LoginPanel reason={reason} />
    </Modal>
  );
}
