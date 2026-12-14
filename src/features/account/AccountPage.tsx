import { Link } from "react-router-dom";
import { Coins, LogOut, Wallet } from "lucide-react";
import { signOut, useSession } from "@/core/auth/session";
import { useWallet } from "@/core/billing/wallet";
import { Mascot } from "@/ui/mascot/Mascot";
import { Button } from "@/ui/Button";
import { RequireAuth } from "./Login";
import "./account.css";

/** Perfil de la cuenta (sobre todo para celulares, desde la barra inferior) */
export default function AccountPage() {
  return (
    <RequireAuth reason="Entra con tu cuenta para ver tu perfil y tus créditos.">
      <Profile />
    </RequireAuth>
  );
}

function Profile() {
  const account = useSession((s) => s.account)!;
  const balance = useWallet((s) => s.balance);
  const first = account.name.split(" ")[0];
  return (
    <div className="container account-page">
      <section className="panel panel--pad account-card">
        {account.avatar ? (
          <img className="account-card__avatar" src={account.avatar} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="account-card__avatar account-initial">{first[0]?.toUpperCase()}</span>
        )}
        <div className="stack" style={{ ["--gap" as string]: "2px" }}>
          <h1>{account.name}</h1>
          <span className="muted">{account.email ?? "Cuenta demo en este navegador"}</span>
        </div>
      </section>
      <section className="panel panel--pad account-balance">
        <Mascot mood={balance > 0 ? "happy" : "think"} size={72} title="" />
        <div className="stack" style={{ ["--gap" as string]: "4px" }}>
          <span className="eyebrow">Tu saldo</span>
          <strong className="account-balance__num">
            <Coins size={22} /> {balance} créditos
          </strong>
          <span className="muted">{balance > 0 ? "¡Listo para seguir estudiando!" : "Recarga para seguir jugando."}</span>
        </div>
      </section>
      <div className="stack">
        <Link to="/creditos" className="btn btn--primary btn--lg btn--block">
          <Wallet size={18} /> Recargar y ver movimientos
        </Link>
        <Button variant="ghost" block icon={<LogOut size={18} />} onClick={() => signOut()}>
          Cerrar sesión
        </Button>
      </div>
    </div>
  );
}
