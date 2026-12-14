import { useEffect, useState } from "react";
import { Gift, X } from "lucide-react";
import { useWallet } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import "./daily.css";

/**
 * Entrega el regalo diario al abrir la app (y al volver a la pestaña si cambió el día).
 * Un regalo por día entrado: si no entras un día, ese día no se acumula.
 */
export function DailyBonus() {
  const claimDaily = useWallet((s) => s.claimDaily);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const claim = () => {
      const got = claimDaily();
      if (got) setShown(got);
    };
    claim();
    const onVisible = () => document.visibilityState === "visible" && claim();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [claimDaily]);

  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(0), 6000);
    return () => clearTimeout(t);
  }, [shown]);

  if (!shown) return null;
  return (
    <div className="daily-toast" role="status">
      <Gift size={20} />
      <div>
        <strong>+{shown} créditos de regalo</strong>
        <span>Por entrar hoy. Vuelve mañana por {PRICES.dailyBonus} más.</span>
      </div>
      <button onClick={() => setShown(0)} aria-label="Cerrar">
        <X size={16} />
      </button>
    </div>
  );
}
