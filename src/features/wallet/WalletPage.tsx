import { useState } from "react";
import { Coins, Gift, History, ShieldCheck, Sparkles } from "lucide-react";
import { CREDIT_PACKAGES, PRICES, formatPen, type CreditPackage } from "@/core/billing/pricing";
import { useWallet } from "@/core/billing/wallet";
import { isOnlineBackend } from "@/core/backend";
import { startCheckout } from "@/core/billing/checkout";
import { Button } from "@/ui/Button";
import "./wallet.css";

export default function WalletPage() {
  const { balance, history, credit } = useWallet();
  const freeLeft = useWallet((s) => s.freeRoomsLeft());
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const buy = async (pkg: CreditPackage) => {
    setBusy(pkg.id);
    setMsg(null);
    const res = await startCheckout(pkg);
    setBusy(null);
    if (res.kind === "demo") {
      credit(pkg.credits + pkg.bonus, `Recarga demo ${formatPen(pkg.pricePen)}`);
      setMsg(`Modo demo: se agregaron ${pkg.credits + pkg.bonus} créditos sin cobro real.`);
    } else if (res.kind === "pending") setMsg("Pago enviado. Tus créditos aparecerán apenas Culqi confirme la operación.");
    else if (res.kind === "error") setMsg(res.message);
  };

  return (
    <div className="container wallet">
      <section className="wallet__head">
        <div className="wallet__balance panel panel--pad">
          <span className="eyebrow">Tu saldo</span>
          <div className="row">
            <Coins size={30} color="var(--warning)" />
            <strong className="wallet__num">{balance}</strong>
            <span className="muted">créditos</span>
          </div>
          <p className="muted">
            {freeLeft > 0 ? (
              <>
                <Gift size={14} style={{ verticalAlign: -2 }} /> Te queda {freeLeft} sala gratis esta semana.
              </>
            ) : (
              "Ya usaste tu sala gratis de esta semana."
            )}
          </p>
        </div>
        <div className="panel panel--pad stack wallet__rules">
          <h3>Cómo se usan los créditos</h3>
          <ul>
            <li><Gift size={14} style={{ verticalAlign: -2 }} /> <strong>{PRICES.dailyBonus} créditos gratis</strong> cada día que entras a SaludPlay.</li>
            <li><strong>{PRICES.soloSession} crédito</strong> por sesión individual: repaso o práctica en Osteo Cards, desafío o caso clínico en Microscopio, partida contra bots en MediPolis o una guardia individual.</li>
            <li><strong>{PRICES.localGroup} crédito</strong> por partida grupal en el mismo dispositivo.</li>
            <li><strong>{PRICES.groupRoom} créditos</strong> por sala online. Paga solo quien la crea; los invitados entran gratis y hay revanchas por <strong>{PRICES.roomDurationHours} h</strong>.</li>
            <li><strong>{PRICES.freeRoomsPerWeek} sala gratis</strong> cada semana para probar con tu grupo.</li>
            <li>Explorar huesos y el atlas del microscopio son gratis.</li>
          </ul>
        </div>
      </section>

      <section className="stack">
        <h2>Recargar</h2>
        <p className="muted">Paga con Yape o tarjeta. Los créditos no vencen.</p>
        <div className="packages">
          {CREDIT_PACKAGES.map((p) => (
            <div key={p.id} className={`pkg panel ${p.highlight ? "is-highlight" : ""}`}>
              {p.highlight && <span className="badge badge--accent pkg__tag"><Sparkles size={12} /> Más elegido</span>}
              <div className="pkg__credits">
                <strong>{p.credits + p.bonus}</strong>
                <span>créditos</span>
              </div>
              {p.bonus > 0 ? <span className="badge badge--warning">+{p.bonus} de regalo</span> : <span className="badge">Sin bono</span>}
              <p className="pkg__price">{formatPen(p.pricePen)}</p>
              <p className="subtle pkg__rooms">≈ {p.credits + p.bonus} sesiones o {Math.floor((p.credits + p.bonus) / PRICES.groupRoom)} salas online</p>
              <Button variant={p.highlight ? "primary" : "default"} block disabled={busy !== null} onClick={() => buy(p)}>
                {busy === p.id ? "Procesando" : "Recargar"}
              </Button>
            </div>
          ))}
        </div>
        <p className="subtle wallet__secure">
          <ShieldCheck size={14} /> {isOnlineBackend ? "Pagos procesados por Culqi. Nunca guardamos los datos de tu tarjeta." : "Modo demo: no se realizan cobros reales. Configura Supabase y Culqi para producción."}
        </p>
        {msg && <p className="wallet__msg">{msg}</p>}
      </section>

      <section className="panel panel--pad stack">
        <div className="row">
          <History size={18} />
          <h3>Movimientos</h3>
        </div>
        {history.length === 0 ? (
          <p className="muted">Aún no tienes movimientos.</p>
        ) : (
          <ul className="txs">
            {history.slice(0, 20).map((t) => (
              <li key={t.id}>
                <span>{t.reason}</span>
                <span className="subtle">{new Date(t.at).toLocaleString("es-PE", { dateStyle: "short", timeStyle: "short" })}</span>
                <strong className={t.amount > 0 ? "pos" : t.amount < 0 ? "neg" : ""}>{t.amount > 0 ? `+${t.amount}` : t.amount}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
