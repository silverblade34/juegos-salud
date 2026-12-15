import { supabase } from "@/core/backend";
import { useWallet } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import { BroadcastTransport } from "./broadcastTransport";
import { RoomClient } from "./roomClient";
import { SupabaseTransport } from "./supabaseTransport";
import type { GameOptions } from "@/core/games/types";
import type { MemberInfo, RoomMeta } from "./types";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin O/0/I/1 para evitar confusiones

export function generateRoomCode(len = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export const roomUrl = (code: string) => `${location.origin}/sala/${code}`;

export type CreateRoomResult = { ok: true; code: string; usedFree: boolean } | { ok: false; reason: "no-credits" | "error"; message: string };

export async function createRoom(opts: { gameId: string; gameTitle: string; packId?: string; options?: GameOptions; maxPlayers: number; host: MemberInfo }): Promise<CreateRoomResult> {
  if (supabase) {
    // El servidor cobra créditos y crea la sala en una sola transacción (ver supabase/migrations).
    const { data, error } = await supabase.rpc("create_room", {
      p_game_id: opts.gameId,
      p_pack_id: opts.packId ?? null,
      p_max_players: opts.maxPlayers
    });
    if (error) {
      const noCredits = error.message.includes("INSUFFICIENT_CREDITS");
      return { ok: false, reason: noCredits ? "no-credits" : "error", message: noCredits ? "No tienes créditos suficientes." : error.message };
    }
    const { code, used_free } = data as { code: string; used_free: boolean };
    seedMeta(code, opts);
    return { ok: true, code, usedFree: used_free };
  }

  const pay = useWallet.getState().payForRoom(opts.gameTitle);
  if (!pay.ok) return { ok: false, reason: "no-credits", message: "No tienes créditos suficientes." };
  const code = generateRoomCode();
  seedMeta(code, opts);
  return { ok: true, code, usedFree: pay.usedFree };
}

function seedMeta(code: string, opts: { gameId: string; packId?: string; options?: GameOptions; maxPlayers: number; host: MemberInfo }) {
  const now = Date.now();
  const meta: RoomMeta = {
    code,
    hostId: opts.host.id,
    gameId: opts.gameId,
    packId: opts.packId,
    options: opts.options,
    status: "lobby",
    members: [opts.host],
    maxPlayers: opts.maxPlayers,
    createdAt: now,
    expiresAt: now + PRICES.roomDurationHours * 3600_000
  };
  RoomClient.seedLocal(meta);
}

export function openRoom(code: string, me: MemberInfo) {
  const transport = supabase ? new SupabaseTransport(supabase) : new BroadcastTransport();
  return new RoomClient(code.toUpperCase(), me, transport);
}
