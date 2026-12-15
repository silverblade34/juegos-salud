import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Coins, DoorOpen, Gamepad2, LogIn, LogOut, RefreshCw, UserRound, Wallet } from "lucide-react";
import { useWallet } from "@/core/billing/wallet";
import { signOut, useSession } from "@/core/auth/session";
import { LoginModal } from "@/features/account/Login";
import { closeLogin, openLogin, useLoginPrompt } from "@/features/account/loginPrompt";
import { Mascot } from "@/ui/mascot/Mascot";
import { InstallPrompt } from "./InstallPrompt";
import { UpdatePrompt } from "./UpdatePrompt";
import "@/features/account/account.css";
import "./shell.css";

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="SaludPlay, inicio">
      <Mascot mood="idle" size={34} title="" className="logo__mascot" />
      <span>
        Salud<b>Play</b>
      </span>
    </Link>
  );
}

function AccountButton({ onLogin }: { onLogin: () => void }) {
  const status = useSession((s) => s.status);
  const account = useSession((s) => s.account);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  if (status !== "signed-in" || !account)
    return (
      <button className="btn btn--sm btn--primary topbar__login" onClick={onLogin} disabled={status === "loading"}>
        <LogIn size={16} /> Entrar
      </button>
    );
  const first = account.name.split(" ")[0];
  return (
    <div className="account-wrap" ref={wrap}>
      <button className="account-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Cuenta de ${account.name}`}>
        {account.avatar ? <img src={account.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="account-initial">{first[0]?.toUpperCase()}</span>}
        <span>{first}</span>
      </button>
      {open && (
        <div className="account-menu panel" role="menu">
          <header>
            <strong>{account.name}</strong>
            <small>{account.email ?? "Cuenta demo en este navegador"}</small>
          </header>
          <Link to="/creditos" role="menuitem">
            <Wallet size={16} /> Mis créditos
          </Link>
          <button role="menuitem" onClick={() => signOut()}>
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}

function RefreshAppButton() {
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    } catch {
      // si falla la consulta al SW, igual recargamos la página
    }
    window.location.reload();
  };
  return (
    <button
      type="button"
      className={`btn btn--sm btn--ghost topbar__refresh ${busy ? "is-busy" : ""}`}
      onClick={refresh}
      disabled={busy}
      title="Buscar y aplicar actualizaciones"
      aria-label="Actualizar aplicación"
    >
      <RefreshCw size={15} />
      <span>Actualizar</span>
    </button>
  );
}

export function AppShell() {
  const balance = useWallet((s) => s.balance);
  const signedIn = useSession((s) => s.status === "signed-in");
  const login = useLoginPrompt();
  useEffect(() => {
    if (signedIn) closeLogin();
  }, [signedIn]);
  return (
    <div className="shell">
      <header className="topbar">
        <div className="container topbar__in">
          <Logo />
          <nav className="topbar__nav">
            <NavLink to="/" end>
              <Gamepad2 size={16} /> Juegos
            </NavLink>
            <NavLink to="/unirse">
              <DoorOpen size={16} /> Unirse a sala
            </NavLink>
          </nav>
          <div className="spacer" />
          <RefreshAppButton />
          {signedIn && (
            <Link to="/creditos" className="credits-pill" aria-label={`${balance} créditos`}>
              <Coins size={16} />
              <strong>{balance}</strong>
              <span>créditos</span>
            </Link>
          )}
          <AccountButton onLogin={() => openLogin()} />
        </div>
      </header>
      <InstallPrompt />
      <main>
        <Outlet />
      </main>
      <footer className="footer container">
        <Mascot mood="sleep" size={36} title="" />
        <span className="subtle">SaludPlay · Material de estudio. No reemplaza la formación clínica supervisada.</span>
      </footer>
      {/* navegación inferior en celulares */}
      <nav className="tabbar" aria-label="Navegación principal">
        <NavLink to="/" end>
          <Gamepad2 size={20} />
          <span>Juegos</span>
        </NavLink>
        <NavLink to="/unirse">
          <DoorOpen size={20} />
          <span>Unirse</span>
        </NavLink>
        <NavLink to="/creditos">
          <Coins size={20} />
          <span>{signedIn ? `${balance} créditos` : "Créditos"}</span>
        </NavLink>
        {signedIn ? (
          <NavLink to="/cuenta">
            <UserRound size={20} />
            <span>Cuenta</span>
          </NavLink>
        ) : (
          <button onClick={() => openLogin()}>
            <LogIn size={20} />
            <span>Entrar</span>
          </button>
        )}
      </nav>
      {login.open && <LoginModal onClose={closeLogin} reason={login.reason} />}
      <UpdatePrompt />
    </div>
  );
}
