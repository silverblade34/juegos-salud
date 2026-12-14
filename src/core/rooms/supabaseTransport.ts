import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { MemberInfo, RoomMessage, RoomTransport } from "./types";

/** Transporte online con Supabase Realtime: broadcast para mensajes y presence
 *  para saber quién está conectado. */
export class SupabaseTransport implements RoomTransport {
  private channel?: RealtimeChannel;
  private msgCbs = new Set<(m: RoomMessage) => void>();
  private presCbs = new Set<(o: MemberInfo[]) => void>();
  private online: MemberInfo[] = [];

  constructor(private client: SupabaseClient) {}

  connect(code: string, me: MemberInfo) {
    return new Promise<void>((resolve, reject) => {
      const ch = this.client.channel(`room:${code}`, {
        config: { broadcast: { self: false, ack: false }, presence: { key: me.id } }
      });
      ch.on("broadcast", { event: "msg" }, ({ payload }) => {
        this.msgCbs.forEach((cb) => cb(payload as RoomMessage));
      });
      ch.on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<MemberInfo>();
        this.online = Object.values(state).map((metas) => ({ id: metas[0].id, name: metas[0].name }));
        this.presCbs.forEach((cb) => cb(this.online));
      });
      ch.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await ch.track({ id: me.id, name: me.name });
          resolve();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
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
  close() {
    void this.channel?.unsubscribe();
  }
}
