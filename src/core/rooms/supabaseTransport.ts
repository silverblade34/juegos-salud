import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { MemberInfo, RoomMessage, RoomTransport } from "./types";

/** Transporte online con Supabase Realtime: broadcast para mensajes y presence
 *  para saber quién está conectado. */
export class SupabaseTransport implements RoomTransport {
  private channel?: RealtimeChannel;
  private msgCbs = new Set<(m: RoomMessage) => void>();
  private presCbs = new Set<(o: MemberInfo[]) => void>();
  private online: MemberInfo[] = [];
  private reCbs = new Set<() => void>();
  private args?: { code: string; me: MemberInfo };

  constructor(private client: SupabaseClient) {}

  connect(code: string, me: MemberInfo) {
    this.args = { code, me };
    return new Promise<void>((resolve, reject) => {
      const ch = this.client.channel(`room:${code}`, {
        config: { broadcast: { self: false, ack: false }, presence: { key: me.id } }
      });
      ch.on("broadcast", { event: "msg" }, ({ payload }) => {
        this.msgCbs.forEach((cb) => cb(payload as RoomMessage));
      });
      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<MemberInfo>();
        this.online = Object.values(state).map((metas) => ({ id: metas[0].id, name: metas[0].name, char: metas[0].char }));
        this.presCbs.forEach((cb) => cb(this.online));
      });
      let joined = false;
      ch.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await ch.track({ id: me.id, name: me.name, char: me.char });
          if (joined) this.reCbs.forEach((cb) => cb());
          joined = true;
          resolve();
        } else if (!joined && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) {
          reject(new Error(`No se pudo conectar a la sala (${status})`));
        }
      });
      this.channel = ch;
    });
  }

  send(msg: RoomMessage) {
    void this.channel?.send({ type: "broadcast", event: "msg", payload: msg });
  }
  onMessage(cb: (m: RoomMessage) => void) {
    this.msgCbs.add(cb);
    return () => this.msgCbs.delete(cb);
  }
  onPresence(cb: (o: MemberInfo[]) => void) {
    this.presCbs.add(cb);
    cb(this.online);
    return () => this.presCbs.delete(cb);
  }
  onReconnect(cb: () => void) {
    this.reCbs.add(cb);
    return () => this.reCbs.delete(cb);
  }
  /** Tira el canal y lo vuelve a crear: también reconecta el socket si quedó colgado
   *  (celulares que suspenden la red sin cerrar el WebSocket). */
  async reconnect() {
    if (!this.args) return;
    const old = this.channel;
    this.channel = undefined;
    if (old) await this.client.removeChannel(old).catch(() => {});
    if (!this.client.realtime.isConnected()) this.client.realtime.connect();
    await this.connect(this.args.code, this.args.me);
    this.reCbs.forEach((cb) => cb());
  }
  close() {
    this.args = undefined;
    const ch = this.channel;
    this.channel = undefined;
    if (ch) void this.client.removeChannel(ch);
  }
}
