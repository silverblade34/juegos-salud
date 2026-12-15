import type { MemberInfo, RoomMember, RoomMessage, RoomMeta, RoomSession, RoomTransport } from "./types";

const STORE = (code: string) => `saludplay.room.${code}`;
const HOST_GRACE_MS = 8000;

export interface RoomSnapshot {
  meta: RoomMeta | null;
  members: RoomMember[];
  isHost: boolean;
  connected: boolean;
  error?: string;
}

/**
 * Cliente de sala con anfitrión como autoridad.
 * - El anfitrión guarda meta + estado (también en localStorage para sobrevivir a recargas).
 * - Los invitados piden sincronización al entrar y reciben meta + último estado.
 * - Si el anfitrión desaparece más de HOST_GRACE_MS, el siguiente miembro conectado toma el rol.
 */
export class RoomClient {
  private meta: RoomMeta | null = null;
  private online: MemberInfo[] = [];
  private state: unknown = undefined;
  private stateV = 0;
  private connected = false;
  private error?: string;
  private listeners = new Set<() => void>();
  private stateCbs = new Set<(s: unknown) => void>();
  private actionCbs = new Set<(a: unknown, from: string) => void>();
  private hostMissingSince: number | null = null;
  private watchdog?: number;
  private syncTimer?: number;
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
      requestSync: () => {
        if (!this.isHost) this.transport.send({ t: "sync-request", from: this.me });
      }
    };
  }

  get isHost() {
    return !!this.meta && this.meta.hostId === this.me.id;
  }

  async start() {
    const saved = localStorage.getItem(STORE(this.code));
    if (saved) {
      const parsed = JSON.parse(saved) as { meta: RoomMeta; state: unknown; v: number };
      this.meta = parsed.meta;
      this.state = parsed.state;
      this.stateV = parsed.v;
    }
    this.transport.onMessage((m) => this.handle(m));
    this.transport.onPresence((o) => {
      this.online = o;
      this.emit();
    });
    try {
      await this.transport.connect(this.code, this.me);
      this.connected = true;
    } catch (e) {
      this.error = (e as Error).message;
    }
    if (this.isHost) this.broadcastAll();
    else {
      const ask = () => this.transport.send({ t: "sync-request", from: this.me });
      ask();
      this.syncTimer = window.setInterval(() => {
        if (this.meta) clearInterval(this.syncTimer);
        else if (this.connected) ask();
      }, 1500);
    }
    this.watchdog = window.setInterval(() => this.checkHost(), 2000);
    this.emit();
  }

  stop() {
    clearInterval(this.watchdog);
    clearInterval(this.syncTimer);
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
    this.meta = { ...this.meta, ...patch };
    this.persist();
    this.transport.send({ t: "meta", meta: this.meta });
    this.emit();
  }

  removeMember(id: string) {
    if (!this.meta) return;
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

  private publishState(state: unknown) {
    if (!this.isHost) return;
    this.state = state;
    this.stateV++;
    this.persist();
    this.transport.send({ t: "state", v: this.stateV, state });
    this.stateCbs.forEach((cb) => cb(state));
  }

  private sendAction(action: unknown) {
    if (this.isHost) this.actionCbs.forEach((cb) => cb(action, this.me.id));
    else this.transport.send({ t: "action", from: this.me.id, action });
  }

  private handle(m: RoomMessage) {
    switch (m.t) {
      case "sync-request": {
        if (!this.isHost || !this.meta) return;
        const known = this.meta.members.some((x) => x.id === m.from.id);
        if (!known && this.meta.status === "lobby" && this.meta.members.length < this.meta.maxPlayers) {
          this.meta = { ...this.meta, members: [...this.meta.members, m.from] };
          this.persist();
        } else if (known && m.from.char !== undefined) {
          this.meta = { ...this.meta, members: this.meta.members.map((x) => (x.id === m.from.id ? { ...x, char: m.from.char } : x)) };
          this.persist();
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
      case "meta":
        this.meta = m.meta;
        clearInterval(this.syncTimer);
        this.emit();
        return;
      case "state":
        if (m.v <= this.stateV && this.stateV !== 0 && !this.isHost) return;
        this.state = m.state;
        this.stateV = m.v;
        this.stateCbs.forEach((cb) => cb(m.state));
        return;
      case "action":
        if (this.isHost) this.actionCbs.forEach((cb) => cb(m.action, m.from));
        return;
    }
  }

  private broadcastAll() {
    if (!this.meta) return;
    this.transport.send({ t: "meta", meta: this.meta });
    if (this.state !== undefined) this.transport.send({ t: "state", v: this.stateV, state: this.state });
  }

  private checkHost() {
    if (!this.meta || this.isHost) return;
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
      this.meta = { ...this.meta, hostId: this.me.id };
      this.persist();
      this.broadcastAll();
      this.emit();
    }
  }

  private persist() {
    if (!this.isHost || !this.meta) return;
    try {
      localStorage.setItem(STORE(this.code), JSON.stringify({ meta: this.meta, state: this.state, v: this.stateV }));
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
    localStorage.setItem(STORE(meta.code), JSON.stringify({ meta, state: undefined, v: 0 }));
  }
}
