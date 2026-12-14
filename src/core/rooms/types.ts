export interface MemberInfo {
  id: string;
  name: string;
}

export interface RoomMember extends MemberInfo {
  online: boolean;
  isHost: boolean;
}

export type RoomStatus = "lobby" | "playing";

/** Datos de la sala que controla el anfitrión y se replican a todos */
export interface RoomMeta {
  code: string;
  hostId: string;
  gameId: string;
  packId?: string;
  status: RoomStatus;
  members: MemberInfo[];
  maxPlayers: number;
  createdAt: number;
  expiresAt: number;
}

/** Mensajes del protocolo. El anfitrión es la autoridad: los demás envían
 *  acciones y el anfitrión responde con el estado completo versionado. */
export type RoomMessage =
  | { t: "sync-request"; from: MemberInfo }
  | { t: "meta"; meta: RoomMeta }
  | { t: "state"; v: number; state: unknown }
  | { t: "action"; from: string; action: unknown };

/** Transporte intercambiable: BroadcastChannel (local, pestañas) o Supabase Realtime. */
export interface RoomTransport {
  connect(code: string, me: MemberInfo): Promise<void>;
  send(msg: RoomMessage): void;
  onMessage(cb: (msg: RoomMessage) => void): () => void;
  onPresence(cb: (online: MemberInfo[]) => void): () => void;
  close(): void;
}

/** Lo que recibe un juego grupal para sincronizarse */
export interface RoomSession {
  code: string;
  me: MemberInfo;
  isHost: boolean;
  members: RoomMember[];
  publishState(state: unknown): void;
  sendAction(action: unknown): void;
  onState(cb: (state: unknown) => void): () => void;
  onAction(cb: (action: unknown, from: string) => void): () => void;
  lastState(): unknown;
}
