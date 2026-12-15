import { create } from "zustand";
import { persist } from "zustand/middleware";
import { supabase } from "@/core/backend";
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
  /** Modo demo: cuentas locales que ya recibieron los créditos de bienvenida */
  welcomed: string[];
  /** Modo demo: regala los créditos de bienvenida una sola vez por cuenta. Devuelve lo entregado. */
  grantWelcome: (accountId: string) => number;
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
      welcomed: [],
      grantWelcome: (accountId) => {
        if (get().welcomed.includes(accountId)) return 0;
        set((s) => ({
          welcomed: [...s.welcomed, accountId],
          balance: s.balance + PRICES.welcomeCredits,
          history: [tx(PRICES.welcomeCredits, "Bienvenida a SaludPlay"), ...s.history].slice(0, 100)
        }));
        return PRICES.welcomeCredits;
      },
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
      version: 3,
      // v1 -> v2: billeteras de desarrollo existentes suben al saldo inicial de prueba
      // v2 -> v3: llegan las cuentas; los saldos de prueba (500) se borran y cada cuenta
      //           empieza con su regalo de bienvenida
      migrate: (persisted, version) => {
        const s = persisted as Partial<WalletState>;
        if (version < 3) return { ...s, balance: 0, history: [], lastDaily: null, welcomed: [] } as unknown as WalletState;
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

/* ------------------------------------------------------------------ servidor */

/** Trae saldo y movimientos de la cuenta (Supabase). No hace nada en modo local. */
export async function refreshWallet() {
  if (!supabase) return;
  await supabase.rpc("claim_welcome_credits");
  const [{ data: w }, { data: txs }] = await Promise.all([
    supabase.from("wallets").select("balance").maybeSingle(),
    supabase.from("wallet_transactions").select("id, amount, reason, created_at").order("created_at", { ascending: false }).limit(50)
  ]);
  useWallet.setState({
    balance: w?.balance ?? 0,
    history: (txs ?? []).map((t) => ({ id: t.id as string, amount: t.amount as number, reason: t.reason as string, at: Date.parse(t.created_at as string) }))
  });
}

export type SpendKind = "solo" | "local";

/**
 * Cobra una acción individual. Devuelve false si no alcanza el saldo (la UI manda a recargar).
 * Con cuenta en Supabase el precio y el descuento los decide el servidor (`spend_credits`).
 */
export async function chargeCredits(amount: number, reason: string, kind: SpendKind = "solo"): Promise<boolean> {
  if (!supabase) return useWallet.getState().spend(amount, reason);
  const { data, error } = await supabase.rpc("spend_credits", { p_kind: kind, p_reason: reason });
  if (error) return false;
  useWallet.setState((s) => ({ balance: data as number, history: [tx(-amount, reason), ...s.history].slice(0, 100) }));
  return true;
}

/** Regalo diario: en el servidor si hay cuenta; si no, local. Devuelve los créditos entregados. */
export async function claimDailyBonus(): Promise<number> {
  if (!supabase) return useWallet.getState().claimDaily();
  const { data, error } = await supabase.rpc("claim_daily_bonus");
  if (error || !data) return 0;
  await refreshWallet();
  return data as number;
}
