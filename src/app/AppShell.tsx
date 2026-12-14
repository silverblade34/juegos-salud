import { Link, NavLink, Outlet } from "react-router-dom";
import { Coins, DoorOpen } from "lucide-react";
import { useWallet } from "@/core/billing/wallet";
import { InstallPrompt } from "./InstallPrompt";
import { UpdatePrompt } from "./UpdatePrompt";
import "./shell.css";

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="SaludPlay, inicio">
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden>
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2dd4bf" />
            <stop offset="1" stopColor="#0ea5e9" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="#111a2d" stroke="rgba(148,163,184,.3)" />
        <path d="M12.5 7.5h7v5h5v7h-5v5h-7v-5h-5v-7h5z" fill="url(#lg)" />
        <circle cx="16" cy="16" r="2.2" fill="#111a2d" />
      </svg>
      <span>
        Salud<b>Play</b>
      </span>
    </Link>
  );
}

export function AppShell() {
  const balance = useWallet((s) => s.balance);
  return (
    <div className="shell">
      <header className="topbar">
        <div className="container topbar__in">
          <Logo />
          <nav className="topbar__nav">
            <NavLink to="/" end>
              Juegos
            </NavLink>
            <NavLink to="/unirse">
              <DoorOpen size={16} /> Unirse a sala
            </NavLink>
          </nav>
          <div className="spacer" />
          <Link to="/creditos" className="credits-pill" aria-label={`${balance} créditos`}>
            <Coins size={16} />
            <strong>{balance}</strong>
            <span>créditos</span>
          </Link>
        </div>
      </header>
      <InstallPrompt />
      <main>
        <Outlet />
      </main>
      <footer className="footer container">
        <span className="subtle">SaludPlay · Material de estudio. No reemplaza la formación clínica supervisada.</span>
      </footer>
      <UpdatePrompt />
    </div>
  );
}
