import { Coins } from "lucide-react";
import "@/features/wallet/daily.css";

/** Precio en créditos de una acción (0 = gratis) */
export function CostTag({ cost, label }: { cost: number; label?: string }) {
  if (!cost) return <span className="cost-tag is-free">{label ?? "Gratis"}</span>;
  return (
    <span className="cost-tag" aria-label={`${cost} ${cost === 1 ? "crédito" : "créditos"}`}>
      <Coins size={13} /> {cost}
    </span>
  );
}
