import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { claimDailyBonus, refreshWallet, useWallet } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import { initSession, useSession } from "@/core/auth/session";
import { supabase } from "@/core/backend";
import { Mascot } from "@/ui/mascot/Mascot";
import "./daily.css";

type Gift = { kind: "welcome" | "daily"; amount: number };

/**
 * Sincroniza la cuenta con la billetera y celebra los regalos:
 *  - Bienvenida: 30 créditos la primera vez que entras (el servidor los da al crear la cuenta;
 *    en modo demo los da la billetera local).
 *  - Regalo diario: al abrir la app (y al volver a la pestaña si cambió el día), solo con cuenta.
 */
export function DailyBonus() {
  const status = useSession((s) => s.status);
  const account = useSession((s) => s.account);
  const [gift, setGift] = useState<Gift | null>(null);

  useEffect(() => initSession(), []);

  useEffect(() => {
    if (status !== "signed-in" || !account) return;
    let alive = true;
    const welcomeKey = `saludplay.welcomed.${account.id}`;
    (async () => {
      let welcome = 0;
      if (supabase) {
        await refreshWallet();
        // el trigger del servidor ya dio la bienvenida: se celebra una sola vez por cuenta
        const got = useWallet.getState().history.find((t) => t.reason === "Bienvenida a SaludPlay");
        if (got && !localStorage.getItem(welcomeKey)) welcome = got.amount;
      } else {
        welcome = useWallet.getState().grantWelcome(account.id);
      }
      if (welcome) localStorage.setItem(welcomeKey, "1");
      const daily = await claimDailyBonus();
      if (!alive) return;
      if (welcome) setGift({ kind: "welcome", amount: welcome + daily });
      else if (daily) setGift({ kind: "daily", amount: daily });
    })();
    const onVisible = async () => {
      if (document.visibilityState !== "visible") return;
      const daily = await claimDailyBonus();
      if (daily && alive) setGift({ kind: "daily", amount: daily });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [status, account]);

  useEffect(() => {
    if (!gift) return;
    const t = setTimeout(() => setGift(null), gift.kind === "welcome" ? 9000 : 6000);
    return () => clearTimeout(t);
  }, [gift]);

  if (!gift) return null;
  const first = account?.name.split(" ")[0];
  return (
    <div className={`daily-toast ${gift.kind === "welcome" ? "is-welcome" : ""}`} role="status">
      <Mascot mood="happy" size={52} title="" />
      <div>
        <strong>
          {gift.kind === "welcome" ? `¡Bienvenido${first ? `, ${first}` : ""}! +${gift.amount} créditos` : `+${gift.amount} créditos de regalo`}
        </strong>
        <span>
          {gift.kind === "welcome"
            ? `Tus ${PRICES.welcomeCredits} créditos de bienvenida ya están en tu billetera. ¡A jugar!`
            : `Por entrar hoy. Vuelve mañana por ${PRICES.dailyBonus} más.`}
        </span>
      </div>
      <button onClick={() => setGift(null)} aria-label="Cerrar">
        <X size={16} />
      </button>
    </div>
  );
}
