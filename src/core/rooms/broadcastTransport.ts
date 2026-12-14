import type { MemberInfo, RoomMessage, RoomTransport } from "./types";

type Envelope = { kind: "msg"; msg: RoomMessage; from: string } | { kind: "ping"; me: MemberInfo } | { kind: "bye"; id: string };

/** Transporte local entre pestañas del mismo navegador. Sirve para desarrollar y
 *  probar salas sin backend (abre el link de la sala en otra pestaña). */
export class BroadcastTransport implements RoomTransport {
  private ch?: BroadcastChannel;
  private me?: MemberInfo;
  private msgCbs = new Set<(m: RoomMessage) => void>();
  private presCbs = new Set<(o: MemberInfo[]) => void>();
  private seen = new Map<string, { info: MemberInfo; at: number }>();
  private timer?: number;

  async connect(code: string, me: MemberInfo) {
    this.me = me;
    this.ch = new BroadcastChannel(`saludplay-room-${code}`);
    this.ch.onmessage = (e: MessageEvent<Envelope>) => {
      const env = e.data;
      if (env.kind === "msg") this.msgCbs.forEach((cb) => cb(env.msg));
      else if (env.kind === "ping") {
        const isNew = !this.seen.has(env.me.id);
        this.seen.set(env.me.id, { info: env.me, at: Date.now() });
        if (isNew) {
          this.emitPresence();
          this.ping();
        }
      } else if (env.kind === "bye") {
        this.seen.delete(env.id);
        this.emitPresence();
      }
    };
    this.seen.set(me.id, { info: me, at: Date.now() });
    this.ping();
    this.timer = window.setInterval(() => {
      this.ping();
      const now = Date.now();
      let changed = false;
      for (const [id, s] of this.seen) {
        if (id !== me.id && now - s.at > 6000) {
          this.seen.delete(id);
          changed = true;
        }
      }
      if (changed) this.emitPresence();
    }, 2000);
    window.addEventListener("pagehide", this.bye);
    this.emitPresence();
  }

  private bye = () => this.me && this.ch?.postMessage({ kind: "bye", id: this.me.id } satisfies Envelope);
  private ping() {
    if (this.me) this.ch?.postMessage({ kind: "ping", me: this.me } satisfies Envelope);
  }
  private emitPresence() {
    const list = [...this.seen.values()].map((s) => s.info);
    this.presCbs.forEach((cb) => cb(list));
  }

  send(msg: RoomMessage) {
    this.ch?.postMessage({ kind: "msg", msg, from: this.me!.id } satisfies Envelope);
  }
  onMessage(cb: (m: RoomMessage) => void) {
    this.msgCbs.add(cb);
    return () => this.msgCbs.delete(cb);
  }
  onPresence(cb: (o: MemberInfo[]) => void) {
    this.presCbs.add(cb);
    cb([...this.seen.values()].map((s) => s.info));
    return () => this.presCbs.delete(cb);
  }
  close() {
    this.bye();
    window.removeEventListener("pagehide", this.bye);
    clearInterval(this.timer);
    this.ch?.close();
  }
}
