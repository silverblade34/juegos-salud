import type { ChatMessage, MemberInfo, RoomMember, RoomMessage, RoomMeta, RoomSession, RoomTransport } from "./types";

const STORE = (code: string) => `saludplay.room.${code}`;
const HOST_GRACE_MS = 10000;
const TICK_MS = 3000;
const RESEND_MS = 1200;
const MAX_TRIES = 15;
const SYNC_THROTTLE_MS = 600;
const CHAT_KEEP = 50;
export const CHAT_MAX_LEN = 140;
/** Invitado sin noticias del anfitrión (que emite un tick cada TICK_MS): primero pide el estado... */
const SILENCE_ASK_MS = 7000;
/** ...y si sigue sin oír nada, rehace la conexión (el socket puede estar muerto sin avisar). */
const SILENCE_RECONNECT_MS = 14000;

export interface RoomSnapshot {
  meta: RoomMeta | null;
  members: RoomMember[];
  isHost: boolean;
  connected: boolean;
  error?: string;
}

type Saved = { meta: RoomMeta; state: unknown; v: number; e?: number };

/** ¿`a` es más nueva que `b`? Gana el mayor (epoch, rev); si empatan con distinto
 *  anfitrión (dos tomaron el rol a la vez) se desempata por id para que todos coincidan. */
export function metaNewer(a: RoomMeta, b: RoomMeta | null) {
  if (!b) return true;
  const ae = a.epoch ?? 0;
  const be = b.epoch ?? 0;
  if (ae !== be) return ae > be;
  const ar = a.rev ?? 0;
  const br = b.rev ?? 0;
  if (ar !== br) return ar > br;
  return a.hostId !== b.hostId && a.hostId < b.hostId;
}

/**
 * Cliente de sala con anfitrión como autoridad.
 * - Todos guardan la última meta + estado en localStorage: al recargar se ve la partida al instante.
 * - Los invitados piden sincronización al entrar y el anfitrión emite un latido (`tick`):
 *   si a alguien le falta un mensaje, lo nota y vuelve a pedir el estado.
 * - Las acciones de los invitados se reenvían hasta que el anfitrión las confirma (`ack`).
 * - Si el anfitrión desaparece más de HOST_GRACE_MS, el siguiente miembro conectado toma el rol
 *   subiendo el `epoch`; un anfitrión viejo que vuelve recibe la meta nueva y pasa a invitado.
 */
export class RoomClient {
  private meta: RoomMeta | null = null;
  private online: MemberInfo[] = [];
  private state: unknown = undefined;
  private stateE = 0;
  private stateV = 0;
  /** ya recibimos la meta por la red (lo guardado puede estar viejo) */
  private fresh = false;
  private connected = false;
  private error?: string;
  private listeners = new Set<() => void>();
  private stateCbs = new Set<(s: unknown) => void>();
  private actionCbs = new Set<(a: unknown, from: string) => void>();
  private hostMissingSince: number | null = null;
  private timers: number[] = [];
  private lastAsk = 0;
  /** última vez que oímos al anfitrión (cualquier mensaje suyo) */
  private lastHeard = Date.now();
  private reconnecting = false;
  private seq = Date.now();
  private outbox = new Map<number, { action: unknown; tries: number }>();
  private processed = new Set<string>();
  /** quitados por el anfitrión: no se vuelven a agregar solos */
  private kicked = new Set<string>();
  private chat: ChatMessage[] = [];
  private chatCbs = new Set<(m: ChatMessage) => void>();
  private snapshot: RoomSnapshot = { meta: null, members: [], isHost: false, connected: false };
  readonly session: RoomSession;

  constructor(
    readonly code: string,
    public me: MemberInfo,
    private transport: RoomTransport
  ) {
    const self = this;
    this.session = {
      code,
      me,
      get isHost() {
        return self.isHost;
      },
      get members() {
        return self.snapshot.members;
      },
      get options() {
        return self.meta?.options;
      },
      publishState: (s) => this.publishState(s),
      sendAction: (a) => this.sendAction(a),
      onState: (cb) => {
        this.stateCbs.add(cb);
        return () => this.stateCbs.delete(cb);
      },
      onAction: (cb) => {
        this.actionCbs.add(cb);
        return () => this.actionCbs.delete(cb);
      },
      lastState: () => this.state,
      requestSync: () => this.resync()
    };
  }

  get isHost() {
    return !!this.meta && this.meta.hostId === this.me.id;
  }

  async start() {
    try {
      const saved = localStorage.getItem(STORE(this.code));
      if (saved) {
        const parsed = JSON.parse(saved) as Saved;
        this.meta = parsed.meta;
        this.state = parsed.state;
        this.stateV = parsed.v ?? 0;
        this.stateE = parsed.e ?? 0;
      }
    } catch {
      /* guardado corrupto: se pide todo al anfitrión */
    }
    this.emit();
    this.transport.onMessage((m) => this.handle(m));
    this.transport.onPresence((o) => {
      this.online = o;
      if (this.isHost) this.absorbPresence();
      this.emit();
    });
    this.transport.onReconnect?.(() => this.resync(true));
    try {
      await this.transport.connect(this.code, this.me);
      this.connected = true;
    } catch (e) {
      this.error = (e as Error).message;
    }
    this.resync(true);
    this.every(1000, () => {
      if (!this.fresh && !this.isHost && this.connected) this.ask(true);
    });
    this.every(TICK_MS, () => this.tick());
    this.every(RESEND_MS, () => this.resend());
    this.every(2000, () => this.checkHost());
    this.every(2000, () => this.watchSilence());
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("online", this.onVisible);
    this.emit();
  }

  stop() {
    this.timers.forEach((t) => clearInterval(t));
    this.timers = [];
    document.removeEventListener("visibilitychange", this.onVisible);
    window.removeEventListener("online", this.onVisible);
    this.transport.close();
  }

  subscribe(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  getSnapshot = () => this.snapshot;

  /** Solo anfitrión */
  updateMeta(patch: Partial<RoomMeta>) {
    if (!this.meta || !this.isHost) return;
    this.setMeta({ ...this.meta, ...patch });
    this.transport.send({ t: "meta", meta: this.meta });
    this.emit();
  }

  removeMember(id: string) {
    if (!this.meta) return;
    this.kicked.add(id);
    this.updateMeta({ members: this.meta.members.filter((m) => m.id !== id) });
  }

  /** Cualquier jugador en el lobby puede cambiar su avatar */
  setChar(char: number) {
    this.me = { ...this.me, char };
    if (this.isHost && this.meta) {
      this.updateMeta({ members: this.meta.members.map((m) => (m.id === this.me.id ? { ...m, char } : m)) });
    } else {
      this.transport.send({ t: "set-char", id: this.me.id, char });
    }
  }

  /** Chat de la sala: va directo a todos (no pasa por el anfitrión) */
  sendChat(raw: string) {
    const text = raw.trim().slice(0, CHAT_MAX_LEN);
    if (!text) return;
    const msg: ChatMessage = { id: `${this.me.id}:${++this.seq}`, from: this.me.id, name: this.me.name, char: this.me.char, text, at: Date.now() };
    this.addChat(msg);
    this.transport.send({ t: "chat", msg });
  }
  onChat(cb: (m: ChatMessage) => void) {
    this.chatCbs.add(cb);
    return () => {
      this.chatCbs.delete(cb);
    };
  }
  chatLog = () => this.chat;

  // ---------------------------------------------------------------- interno

  private addChat(m: ChatMessage) {
    if (this.chat.some((x) => x.id === m.id)) return;
    this.chat = [...this.chat, m].slice(-CHAT_KEEP);
    this.chatCbs.forEach((cb) => cb(m));
  }

  private every(ms: number, fn: () => void) {
    this.timers.push(window.setInterval(fn, ms));
  }

  private onVisible = () => {
    if (document.visibilityState !== "visible") return;
    // al volver, si el anfitrión no contesta pronto, el vigilante rehace la conexión
    this.lastHeard = Math.min(this.lastHeard, Date.now() - SILENCE_ASK_MS);
    this.resync(true);
  };

  /** Anfitrión: reenvía todo. Invitado: pide todo. */
  private resync(force = false) {
    if (this.isHost) this.broadcastAll();
    else this.ask(force);
  }

  private ask(force = false) {
    const now = Date.now();
    if (!force && now - this.lastAsk < SYNC_THROTTLE_MS) return;
    this.lastAsk = now;
    this.transport.send({ t: "sync-request", from: this.me });
  }

  /** Cambia la meta como anfitrión (sube rev para que todos la reconozcan como nueva) */
  private setMeta(next: RoomMeta) {
    this.meta = { ...next, rev: (this.meta?.rev ?? 0) + 1 };
    this.persist();
  }

  private publishState(state: unknown) {
    if (!this.isHost) return;
    this.state = state;
    this.stateE = this.meta?.epoch ?? 0;
    this.stateV++;
    this.persist();
    this.transport.send({ t: "state", e: this.stateE, v: this.stateV, state });
    this.stateCbs.forEach((cb) => cb(state));
  }

  private sendAction(action: unknown) {
    if (this.isHost) {
      this.actionCbs.forEach((cb) => cb(action, this.me.id));
      return;
    }
    const seq = ++this.seq;
    this.outbox.set(seq, { action, tries: 0 });
    this.transport.send({ t: "action", from: this.me.id, seq, action });
  }

  private resend() {
    if (this.isHost) {
      // pasamos a ser anfitrión con acciones sin confirmar: se aplican aquí mismo
      const pending = [...this.outbox.values()];
      this.outbox.clear();
      pending.forEach((p) => this.actionCbs.forEach((cb) => cb(p.action, this.me.id)));
      return;
    }
    for (const [seq, p] of this.outbox) {
      if (++p.tries > MAX_TRIES) {
        this.outbox.delete(seq);
        continue;
      }
      this.transport.send({ t: "action", from: this.me.id, seq, action: p.action });
    }
  }

  private tick() {
    if (!this.isHost || !this.meta) return;
    this.transport.send({ t: "tick", hostId: this.meta.hostId, e: this.meta.epoch ?? 0, rev: this.meta.rev ?? 0, se: this.stateE, v: this.stateV });
  }

  private stateNewer(e: number, v: number) {
    return e > this.stateE || (e === this.stateE && v > this.stateV);
  }

  /** Anfitrión en el lobby: quien aparece conectado entra a la sala sin esperar su mensaje */
  private absorbPresence() {
    const meta = this.meta;
    if (!meta || meta.status !== "lobby") return;
    const known = new Set(meta.members.map((m) => m.id));
    const fresh = this.online.filter((o) => o.id && o.name && !known.has(o.id) && !this.kicked.has(o.id));
    if (!fresh.length) return;
    const room = meta.maxPlayers - meta.members.length;
    if (room <= 0) return;
    this.setMeta({ ...meta, members: [...meta.members, ...fresh.slice(0, room)] });
    this.broadcastAll();
  }

  private handle(m: RoomMessage) {
    if (m.t === "meta" || m.t === "state" || m.t === "tick" || (m.t === "ack" && m.to === this.me.id)) this.lastHeard = Date.now();
    switch (m.t) {
      case "sync-request": {
        if (!this.isHost || !this.meta) return;
        const known = this.meta.members.some((x) => x.id === m.from.id);
        if (!known && !this.kicked.has(m.from.id) && this.meta.status === "lobby" && this.meta.members.length < this.meta.maxPlayers) {
          this.setMeta({ ...this.meta, members: [...this.meta.members, m.from] });
        } else if (known && m.from.char !== undefined && this.meta.status === "lobby") {
          const cur = this.meta.members.find((x) => x.id === m.from.id);
          if (cur?.char !== m.from.char) this.setMeta({ ...this.meta, members: this.meta.members.map((x) => (x.id === m.from.id ? { ...x, char: m.from.char } : x)) });
        }
        this.broadcastAll();
        this.emit();
        return;
      }
      case "set-char": {
        if (!this.isHost || !this.meta) return;
        this.updateMeta({ members: this.meta.members.map((x) => (x.id === m.id ? { ...x, char: m.char } : x)) });
        return;
      }
      case "meta": {
        this.fresh = true;
        if (metaNewer(m.meta, this.meta)) {
          this.meta = m.meta;
          this.persist();
          this.emit();
        } else if (this.isHost && metaNewer(this.meta!, m.meta)) {
          // alguien con una meta vieja cree ser anfitrión: le mandamos la buena
          this.broadcastAll();
        }
        return;
      }
      case "state": {
        const e = m.e ?? 0;
        if (!this.stateNewer(e, m.v)) return;
        this.state = m.state;
        this.stateE = e;
        this.stateV = m.v;
        this.persist();
        this.stateCbs.forEach((cb) => cb(m.state));
        return;
      }
      case "action": {
        if (!this.isHost) return;
        if (m.seq !== undefined) {
          const key = `${m.from}:${m.seq}`;
          if (!this.processed.has(key)) {
            this.processed.add(key);
            if (this.processed.size > 400) this.processed.delete(this.processed.values().next().value!);
            this.actionCbs.forEach((cb) => cb(m.action, m.from));
          }
          this.transport.send({ t: "ack", to: m.from, seq: m.seq });
        } else {
          this.actionCbs.forEach((cb) => cb(m.action, m.from));
        }
        return;
      }
      case "chat": {
        const c = m.msg;
        if (!c || typeof c.text !== "string" || c.from === this.me.id) return;
        this.addChat({ ...c, text: c.text.slice(0, CHAT_MAX_LEN), name: String(c.name).slice(0, 24) });
        return;
      }
      case "ack":
        if (m.to === this.me.id) this.outbox.delete(m.seq);
        return;
      case "tick": {
        const theirs = { ...(this.meta ?? ({} as RoomMeta)), hostId: m.hostId, epoch: m.e, rev: m.rev };
        if (this.isHost) {
          if (m.hostId === this.me.id) return;
          if (metaNewer(this.meta!, theirs)) this.broadcastAll();
          else this.ask(true);
          return;
        }
        const behind = !this.meta || metaNewer(theirs, this.meta) || this.stateNewer(m.se, m.v);
        if (behind) this.ask();
        return;
      }
    }
  }

  private broadcastAll() {
    if (!this.meta) return;
    this.transport.send({ t: "meta", meta: this.meta });
    if (this.state !== undefined) this.transport.send({ t: "state", e: this.stateE, v: this.stateV, state: this.state });
  }

  /** Invitado: el anfitrión manda un tick cada pocos segundos. Si dejamos de oírlo pero sigue
   *  en la presencia, lo más probable es que nuestro socket haya dejado de recibir: lo rehacemos. */
  private watchSilence() {
    if (this.isHost || !this.connected || this.reconnecting) return;
    if (document.visibilityState === "hidden") return;
    const quiet = Date.now() - this.lastHeard;
    if (quiet < SILENCE_ASK_MS) return;
    if (quiet < SILENCE_RECONNECT_MS || !this.transport.reconnect) {
      this.ask();
      return;
    }
    this.reconnecting = true;
    this.lastHeard = Date.now();
    this.transport
      .reconnect()
      .catch(() => {})
      .finally(() => {
        this.reconnecting = false;
        this.resync(true);
      });
  }

  private checkHost() {
    if (!this.meta || this.isHost || !this.connected) return;
    const hostOnline = this.online.some((o) => o.id === this.meta!.hostId);
    if (hostOnline) {
      this.hostMissingSince = null;
      return;
    }
    this.hostMissingSince ??= Date.now();
    if (Date.now() - this.hostMissingSince < HOST_GRACE_MS) return;
    const onlineIds = new Set(this.online.map((o) => o.id));
    const next = this.meta.members.find((mm) => onlineIds.has(mm.id));
    if (next?.id === this.me.id) {
      this.hostMissingSince = null;
      this.meta = { ...this.meta, hostId: this.me.id, epoch: (this.meta.epoch ?? 0) + 1, rev: 0 };
      this.persist();
      this.broadcastAll();
      this.emit();
    }
  }

  private persist() {
    if (!this.meta) return;
    try {
      const saved: Saved = { meta: this.meta, state: this.state, v: this.stateV, e: this.stateE };
      localStorage.setItem(STORE(this.code), JSON.stringify(saved));
    } catch {
      /* sin almacenamiento */
    }
  }

  private emit() {
    const onlineIds = new Set(this.online.map((o) => o.id));
    const members: RoomMember[] = (this.meta?.members ?? []).map((m) => ({
      ...m,
      online: onlineIds.has(m.id),
      isHost: m.id === this.meta?.hostId
    }));
    this.snapshot = { meta: this.meta, members, isHost: this.isHost, connected: this.connected, error: this.error };
    this.listeners.forEach((cb) => cb());
  }

  /** Crea la sala en este dispositivo como anfitrión (modo local). */
  static seedLocal(meta: RoomMeta) {
    localStorage.setItem(STORE(meta.code), JSON.stringify({ meta, state: undefined, v: 0 } satisfies Saved));
  }
}
