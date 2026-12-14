import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEV_STARTING_CREDITS, PRICES } from "./pricing";

/**
 * Billetera de créditos.
 *
 * IMPORTANTE: esta implementación local es SOLO para desarrollo/demo. En producción
 * el saldo vive en Supabase (`wallets` + `wallet_transactions`), se acredita
 * únicamente desde el webhook de Culqi, el regalo diario con `claim_daily_bonus`
 * y se debita con `spend_credits` (ver migración 0002). El cliente nunca decide su propio saldo.
 */
export interface WalletTx {
  id: string;
  at: number;
  amount: number; // + recarga, - consumo
  reason: string;
}

interface WalletState {
  balance: number;
  history: WalletTx[];
  freeRoomsUsed: { weekKey: string; count: number };
  /** Último día (AAAA-MM-DD local) en que se cobró el regalo diario */
  lastDaily: string | null;
  credit: (amount: number, reason: string) => void;
  /** Devuelve true si pudo cobrar */
  spend: (amount: number, reason: string) => boolean;
  /** Usa una sala gratis de la semana si queda; si no, cobra créditos */
  payForRoom: (gameTitle: string) => { ok: boolean; usedFree: boolean };
  freeRoomsLeft: () => number;
  /** Entrega el regalo del día si aún no se cobró hoy. Devuelve los créditos entregados (0 si ya se cobró). */
  claimDaily: () => number;
}

const weekKey = () => {
  const d = new Date();
  const start = new Date(d.getFullYear(), 0, 1);
  return `${d.getFullYear()}-${Math.ceil(((+d - +start) / 864e5 + start.getDay() + 1) / 7)}`;
};

/** Fecha local (no UTC) para que el día cambie a medianoche del usuario */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const txId = () => crypto.randomUUID();
const tx = (amount: number, reason: string): WalletTx => ({ id: txId(), at: Date.now(), amount, reason });

export const useWallet = create<WalletState>()(
  persist(
    (set, get) => ({
      balance: DEV_STARTING_CREDITS,
      history: [tx(DEV_STARTING_CREDITS, "Créditos de desarrollo")],
      freeRoomsUsed: { weekKey: weekKey(), count: 0 },
      lastDaily: null,
      credit: (amount, reason) =>
        set((s) => ({
          balance: s.balance + amount,
          history: [tx(amount, reason), ...s.history].slice(0, 100)
        })),
      spend: (amount, reason) => {
        if (get().balance < amount) return false;
        set((s) => ({
          balance: s.balance - amount,
          history: [tx(-amount, reason), ...s.history].slice(0, 100)
        }));
        return true;
      },
      freeRoomsLeft: () => {
        const f = get().freeRoomsUsed;
        const used = f.weekKey === weekKey() ? f.count : 0;
        return Math.max(0, PRICES.freeRoomsPerWeek - used);
      },
      payForRoom: (gameTitle) => {
        if (get().freeRoomsLeft() > 0) {
          const wk = weekKey();
          set((s) => ({
            freeRoomsUsed: { weekKey: wk, count: (s.freeRoomsUsed.weekKey === wk ? s.freeRoomsUsed.count : 0) + 1 },
            history: [tx(0, `Sala gratis de la semana · ${gameTitle}`), ...s.history].slice(0, 100)
          }));
          return { ok: true, usedFree: true };
        }
        return { ok: get().spend(PRICES.groupRoom, `Sala online · ${gameTitle}`), usedFree: false };
      },
      claimDaily: () => {
        const day = localDay();
        if (get().lastDaily === day) return 0;
        set((s) => ({
          lastDaily: day,
          balance: s.balance + PRICES.dailyBonus,
          history: [tx(PRICES.dailyBonus, "Regalo diario por entrar"), ...s.history].slice(0, 100)
        }));
        return PRICES.dailyBonus;
      }
    }),
    {
      name: "saludplay.wallet.v1",
      version: 2,
      // v1 -> v2: billeteras de desarrollo existentes suben al saldo inicial de prueba
      migrate: (persisted, version) => {
        const s = persisted as Partial<WalletState>;
        if (version < 2) {
          const balance = s.balance ?? 0;
          const topUp = Math.max(0, DEV_STARTING_CREDITS - balance);
          return {
            ...s,
            balance: balance + topUp,
            lastDaily: s.lastDaily ?? null,
            history: topUp ? [tx(topUp, "Créditos de desarrollo"), ...(s.history ?? [])].slice(0, 100) : (s.history ?? [])
          } as WalletState;
        }
        return s as WalletState;
      }
    }
  )
);

/** Cobra una acción individual. Devuelve false si no alcanza el saldo (la UI manda a recargar). */
export const chargeCredits = (amount: number, reason: string) => useWallet.getState().spend(amount, reason);
