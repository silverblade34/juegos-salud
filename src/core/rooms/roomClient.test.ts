import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoomClient } from "./roomClient";
import type { MemberInfo, RoomMessage, RoomMeta, RoomTransport } from "./types";

/** Red falsa en memoria: entrega con un pequeño retraso y puede perder mensajes. */
class Net {
  peers = new Map<string, FakeTransport>();
  drop: (m: RoomMessage, from: string) => boolean = () => false;
  presence() {
    const list = [...this.peers.values()].filter((p) => p.up).map((p) => p.me!);
    this.peers.forEach((p) => p.up && p.presCbs.forEach((cb) => cb(list)));
  }
}

class FakeTransport implements RoomTransport {
  me?: MemberInfo;
  up = false;
  /** socket "zombi": sigue en la presencia pero no recibe nada */
  deaf = false;
  reconnects = 0;
  msgCbs = new Set<(m: RoomMessage) => void>();
  presCbs = new Set<(o: MemberInfo[]) => void>();
  constructor(private net: Net) {}
  async connect(_code: string, me: MemberInfo) {
    this.me = me;
    this.up = true;
    this.net.peers.set(me.id, this);
    this.net.presence();
  }
  send(msg: RoomMessage) {
    if (!this.up || this.net.drop(msg, this.me!.id)) return;
    const copy = JSON.parse(JSON.stringify(msg)) as RoomMessage;
    for (const p of this.net.peers.values()) {
      if (p !== this && p.up && !p.deaf) setTimeout(() => p.up && !p.deaf && p.msgCbs.forEach((cb) => cb(copy)), 5);
    }
  }
  onMessage(cb: (m: RoomMessage) => void) {
    this.msgCbs.add(cb);
    return () => this.msgCbs.delete(cb);
  }
  onPresence(cb: (o: MemberInfo[]) => void) {
    this.presCbs.add(cb);
    return () => this.presCbs.delete(cb);
  }
  async reconnect() {
    this.reconnects++;
    this.deaf = false;
  }
  close() {
    this.up = false;
    this.net.peers.delete(this.me!.id);
    this.net.presence();
  }
}

const stores = new Map<string, Map<string, string>>();
let currentStore = "";
function useDevice(name: string) {
  currentStore = name;
  if (!stores.has(name)) stores.set(name, new Map());
}

beforeEach(() => {
  vi.useFakeTimers();
  stores.clear();
  // los intervalos corren con el localStorage del cliente que los creó
  const every = (fn: () => void, ms: number) => {
    const dev = currentStore;
    return setInterval(() => {
      currentStore = dev;
      fn();
    }, ms);
  };
  vi.stubGlobal("window", { setInterval: every, clearInterval, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => stores.get(currentStore)?.get(k) ?? null,
    setItem: (k: string, v: string) => stores.get(currentStore)?.set(k, v)
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const host: MemberInfo = { id: "h", name: "Ana" };
const guest: MemberInfo = { id: "g", name: "Beto" };

function seed(): RoomMeta {
  const meta: RoomMeta = { code: "ABC123", hostId: "h", gameId: "medipolis", status: "lobby", members: [host], maxPlayers: 4, createdAt: 0, expiresAt: Date.now() + 1e9 };
  useDevice("h");
  RoomClient.seedLocal(meta);
  return meta;
}

/** Cada cliente usa su propio localStorage: se cambia el "dispositivo" antes de cada llamada */
function client(net: Net, me: MemberInfo) {
  useDevice(me.id);
  const c = new RoomClient("ABC123", me, new FakeTransport(net));
  const wrap = <T extends unknown[]>(fn: (...a: T) => void) => (...a: T) => {
    useDevice(me.id);
    fn(...a);
  };
  // el localStorage falso se elige por cliente al recibir mensajes
  const t = (c as unknown as { transport: FakeTransport }).transport;
  const origOn = t.onMessage.bind(t);
  t.onMessage = (cb) => origOn(wrap(cb));
  return c;
}

async function run(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
}

describe("RoomClient", () => {
  it("un invitado entra al lobby apenas aparece conectado", async () => {
    seed();
    const net = new Net();
    const h = client(net, host);
    await h.start();
    net.drop = (m) => m.t === "sync-request"; // aunque se pierda su pedido
    const g = client(net, guest);
    await g.start();
    await run(50);
    expect(h.getSnapshot().meta!.members.map((m) => m.id)).toEqual(["h", "g"]);
    net.drop = () => false;
    await run(1500);
    expect(g.getSnapshot().meta!.members).toHaveLength(2);
  });

  it("reintenta la acción del invitado hasta que el anfitrión la procesa una sola vez", async () => {
    seed();
    const net = new Net();
    const h = client(net, host);
    await h.start();
    const g = client(net, guest);
    await g.start();
    await run(100);
    const got: unknown[] = [];
    h.session.onAction((a) => got.push(a));
    let dropped = 0;
    net.drop = (m) => (m.t === "action" || m.t === "ack") && dropped++ < 3;
    g.session.sendAction({ type: "continue" });
    await run(6000);
    expect(got).toEqual([{ type: "continue" }]);
  });

  it("el invitado recupera un estado perdido gracias al latido del anfitrión", async () => {
    seed();
    const net = new Net();
    const h = client(net, host);
    await h.start();
    const g = client(net, guest);
    await g.start();
    await run(100);
    net.drop = (m) => m.t === "state";
    h.session.publishState({ turn: 2 });
    await run(50);
    expect(g.session.lastState()).toBeUndefined();
    net.drop = () => false;
    await run(3500);
    expect(g.session.lastState()).toEqual({ turn: 2 });
  });

  it("al recargar en plena partida el invitado vuelve a ver el juego", async () => {
    seed();
    const net = new Net();
    const h = client(net, host);
    await h.start();
    let g = client(net, guest);
    await g.start();
    await run(100);
    useDevice("h");
    h.updateMeta({ status: "playing" });
    h.session.publishState({ turn: 1 });
    await run(100);
    g.stop();
    h.session.publishState({ turn: 2 }); // pasa mientras recargaba
    await run(100);
    g = client(net, guest);
    await g.start();
    expect(g.getSnapshot().meta!.status).toBe("playing"); // al instante, desde lo guardado
    await run(1200);
    expect(g.session.lastState()).toEqual({ turn: 2 });
  });

  it("si el anfitrión se va, otro toma el rol; el viejo vuelve como invitado sin pisar la partida", async () => {
    seed();
    const net = new Net();
    let h = client(net, host);
    await h.start();
    const g = client(net, guest);
    await g.start();
    await run(100);
    useDevice("h");
    h.updateMeta({ status: "playing" });
    h.session.publishState({ turn: 1 });
    await run(100);
    h.stop();
    await run(13000);
    expect(g.getSnapshot().isHost).toBe(true);
    useDevice("g");
    g.session.publishState({ turn: 5 });
    h = client(net, host); // vuelve con su meta vieja guardada que dice que él es el anfitrión
    await h.start();
    await run(1500);
    expect(h.getSnapshot().isHost).toBe(false);
    expect(h.session.lastState()).toEqual({ turn: 5 });
    expect(g.getSnapshot().isHost).toBe(true);
    expect(g.session.lastState()).toEqual({ turn: 5 });
  });

  it("si el socket del invitado deja de recibir sin cortarse, se reconecta y entra a la partida", async () => {
    seed();
    const net = new Net();
    const h = client(net, host);
    await h.start();
    const g = client(net, guest);
    await g.start();
    await run(100);
    const gt = (g as unknown as { transport: FakeTransport }).transport;
    gt.deaf = true; // sigue "conectado" en la presencia
    useDevice("h");
    h.updateMeta({ status: "playing" });
    h.session.publishState({ turn: 1 });
    await run(5000);
    expect(g.getSnapshot().meta!.status).toBe("lobby");
    await run(13000);
    expect(gt.reconnects).toBe(1);
    expect(g.getSnapshot().meta!.status).toBe("playing");
    expect(g.session.lastState()).toEqual({ turn: 1 });
  });

  it("si el invitado se perdió el inicio, sale y vuelve a entrar al link, cae dentro de la partida", async () => {
    seed();
    const net = new Net();
    const h = client(net, host);
    await h.start();
    let g = client(net, guest);
    await g.start();
    await run(100);
    expect(h.getSnapshot().meta!.members).toHaveLength(2);
    net.drop = (m) => m.t === "meta" || m.t === "state" || m.t === "tick"; // no le llega nada
    useDevice("h");
    h.updateMeta({ status: "playing" });
    h.session.publishState({ turn: 1 });
    await run(200);
    expect(g.getSnapshot().meta!.status).toBe("lobby");
    g.stop(); // sale
    net.drop = () => false;
    useDevice("h");
    h.session.publishState({ turn: 3 });
    await run(4000);
    g = client(net, guest); // vuelve a abrir el link en el mismo celular
    await g.start();
    await run(300);
    expect(g.getSnapshot().meta!.status).toBe("playing");
    expect(g.getSnapshot().meta!.members.map((m) => m.id)).toEqual(["h", "g"]);
    expect(g.session.lastState()).toEqual({ turn: 3 });
  });

  it("el chat llega a los demás una sola vez y con el nombre de quien lo envía", async () => {
    seed();
    const net = new Net();
    const h = client(net, host);
    await h.start();
    const g = client(net, guest);
    await g.start();
    await run(100);
    const got: string[] = [];
    h.onChat((m) => got.push(`${m.name}: ${m.text}`));
    g.sendChat("  hola  ");
    g.sendChat("   ");
    await run(50);
    expect(got).toEqual(["Beto: hola"]);
    expect(g.chatLog().map((m) => m.text)).toEqual(["hola"]);
  });
});
