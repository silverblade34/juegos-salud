import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Coins, Gift, Sparkles } from "lucide-react";
import { signInAsGuest, useSession } from "@/core/auth/session";
import { useProfile } from "@/core/identity/profile";
import { PRICES } from "@/core/billing/pricing";
import { Character, CHARACTERS } from "@/games/medipolis/Character";
import { Mascot } from "@/ui/mascot/Mascot";
import { FunLoader } from "@/ui/mascot/FunLoader";
import { Button } from "@/ui/Button";
import { Modal } from "@/ui/Modal";
import "@/games/medipolis/medipolis.css";
import "./account.css";

/** Tarjeta de acceso: apodo + avatar como invitado (con 30 créditos) */
export function LoginPanel({ title = "Entra para jugar", reason }: { title?: string; reason?: string }) {
  const [nick, setNick] = useState("");
  const char = useProfile((s) => s.char);
  const setChar = useProfile((s) => s.setChar);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nick.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInAsGuest(nick);
    } catch (err) {
      setError((err as Error).message);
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
      <p className="muted">{reason ?? "Pon tu apodo para entrar como invitado al instante."}</p>
      <ul className="login__perks">
        <li>
          <Gift size={16} />
          <span>
            <strong>{PRICES.welcomeCredits} créditos de regalo</strong> al entrar por primera vez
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
      <form className="stack" style={{ width: "100%", ["--gap" as string]: "10px" }} onSubmit={guest}>
        <input
          className="input"
          autoFocus
          maxLength={18}
          value={nick}
          onChange={(e) => setNick(e.target.value)}
          placeholder="Escribe tu apodo (ej. Michell)"
          aria-label="Tu apodo"
        />
        <div className="field">
          <span>Elige tu avatar · {CHARACTERS[char]?.full ?? CHARACTERS[0].full}</span>
          <div className="mp-avatars mp-avatars--mini" role="radiogroup" aria-label="Elige tu avatar">
            {CHARACTERS.map((c, idx) => (
              <button
                key={c.name}
                type="button"
                role="radio"
                aria-checked={char === idx}
                className={`mp-avatar-btn ${char === idx ? "is-active" : ""}`}
                style={{ ["--c" as string]: c.color }}
                onClick={() => setChar(idx)}
                title={c.full}
              >
                <Character char={idx} mood={char === idx ? "happy" : "neutral"} />
              </button>
            ))}
          </div>
        </div>
        <Button type="submit" variant="primary" size="lg" block disabled={!nick.trim() || busy}>
          {busy ? "Entrando…" : "Entrar como invitado"}
        </Button>
      </form>
      {error && <p className="error">{error}</p>}
      <p className="subtle login__legal">Si entras como invitado se añadirá un código aleatorio a tu apodo (ej. {nick.trim() || "Michell"}#4821).</p>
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
