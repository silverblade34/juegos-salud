import { FunLoader } from "@/ui/mascot/FunLoader";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import { ArrowLeft, Check, Copy, Crown, ExternalLink, MessageCircle, Play, Share2, Smartphone, UserMinus, Users, X } from "lucide-react";
import { useRoomIdentity } from "@/core/identity/roomIdentity";
import { getGame } from "@/core/games/registry";
import { getPack } from "@/core/content/packs";
import { openRoom, roomUrl } from "@/core/rooms/api";
import type { RoomClient, RoomSnapshot } from "@/core/rooms/roomClient";
import { isOnlineBackend } from "@/core/backend";
import { Character, CHARACTERS } from "@/games/medipolis/Character";
import { Button } from "@/ui/Button";
import { ErrorBoundary } from "@/ui/ErrorBoundary";
import { Logo } from "@/app/AppShell";
import { NameDialog } from "./NameDialog";
import { RoomChat } from "./RoomChat";
import "@/games/medipolis/medipolis.css";
import "./rooms.css";

const EMPTY: RoomSnapshot = { meta: null, members: [], isHost: false, connected: false };

export default function RoomPage() {
  const { code: raw = "" } = useParams();
  const code = raw.toUpperCase();
  const nav = useNavigate();
  const profile = useRoomIdentity();
  const [client, setClient] = useState<RoomClient | null>(null);

  useEffect(() => {
    if (!profile.name) return;
    const c = openRoom(code, { id: profile.id, name: profile.name, char: profile.char });
    setClient(c);
    void c.start();
    return () => {
      c.stop();
      setClient(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, profile.id, profile.name]);

  const snap = useSyncExternalStore(
    (cb) => (client ? client.subscribe(cb) : () => {}),
    () => (client ? client.getSnapshot() : EMPTY)
  );

  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 7000);
    return () => clearTimeout(t);
  }, [client]);

  if (!profile.name) {
    return (
      <div className="room-page">
        <NameDialog title="Te invitaron a una sala" onDone={() => {}} onCancel={() => nav("/")} />
      </div>
    );
  }

  const meta = snap.meta;
  if (!meta || !client) {
    return (
      <RoomFrame code={code}>
        <div className="room-empty panel panel--pad stack">
          <h2>Conectando a la sala {code}</h2>
          <p className="muted">
            {slow
              ? isOnlineBackend
                ? "No encontramos la sala o el anfitrión no está conectado. Revisa el código o pídele que abra la sala."
                : "Modo local: las salas funcionan entre pestañas de este navegador. Abre el link en otra pestaña del mismo dispositivo, o configura Supabase para jugar entre celulares."
              : "Buscando al anfitrión"}
          </p>
          {slow && (
            <Link to="/" className="btn">
              Volver al inicio
            </Link>
          )}
        </div>
      </RoomFrame>
    );
  }

  const game = getGame(meta.gameId);
  if (Date.now() > meta.expiresAt) {
    return (
      <RoomFrame>
        <div className="room-empty panel panel--pad stack">
          <h2>Esta sala expiró</h2>
          <p className="muted">Las salas duran 24 horas. Crea una nueva desde el juego.</p>
          <Link to={`/juego/${meta.gameId}`} className="btn btn--primary">
            Ir a {game?.title}
          </Link>
        </div>
      </RoomFrame>
    );
  }

  const amMember = meta.members.some((m) => m.id === profile.id);

  if (meta.status === "playing" && game?.Component) {
    const Game = game.Component;
    return (
      <>
        <ErrorBoundary>
          <Suspense fallback={<FunLoader full />}>
            <Game room={client.session} packId={meta.packId} onExit={() => (snap.isHost ? client.updateMeta({ status: "lobby" }) : nav("/"))} />
          </Suspense>
        </ErrorBoundary>
        {amMember && <RoomChat key={client.code} client={client} />}
      </>
    );
  }

  const full = !amMember && meta.members.length >= meta.maxPlayers;
  const minPlayers = game?.roomMinPlayers ?? game?.minPlayers ?? 2;
  const minOk = meta.members.length >= minPlayers;
  const pack = meta.packId ? getPack(meta.packId) : undefined;

  return (
    <RoomFrame code={snap.isHost ? undefined : code}>
      <div className="room-grid">
        <section className="panel panel--pad stack room-share">
          <span className="eyebrow">{game?.title} · sala</span>
          <h1 className="room-code" aria-label={`Código ${meta.code}`}>
            {meta.code}
          </h1>
          {pack && <p className="muted">{pack.title}</p>}
          <SharePanel code={meta.code} title={game?.title ?? "SaludPlay"} />
        </section>

        <section className="panel panel--pad stack">
          <div className="row">
            <Users size={18} />
            <h3>
              Jugadores {meta.members.length}/{meta.maxPlayers}
            </h3>
          </div>
          {full && <p className="error">La sala está llena.</p>}
          <ul className="members">
            {snap.members.map((m, idx) => (
              <li key={m.id}>
                <span className={`presence ${m.online ? "is-on" : ""}`} aria-label={m.online ? "Conectado" : "Desconectado"} />
                <Character char={m.char ?? idx} className="mp-mini" />
                <strong>{m.name}</strong>
                {m.id === profile.id && <span className="subtle">tú</span>}
                <span className="spacer" />
                {m.isHost && (
                  <span className="badge badge--warning">
                    <Crown size={12} /> Anfitrión
                  </span>
                )}
                {snap.isHost && !m.isHost && (
                  <Button size="sm" variant="ghost" iconOnly icon={<UserMinus size={16} />} aria-label={`Quitar a ${m.name}`} onClick={() => client.removeMember(m.id)} />
                )}
              </li>
            ))}
          </ul>
          <div className="field">
            <span>Tu avatar · {CHARACTERS[profile.char]?.full ?? CHARACTERS[0].full}</span>
            <div className="mp-avatars mp-avatars--mini" role="radiogroup" aria-label="Elige tu avatar">
              {CHARACTERS.map((c, idx) => (
                <button
                  key={c.name}
                  type="button"
                  role="radio"
                  aria-checked={profile.char === idx}
                  className={`mp-avatar-btn ${profile.char === idx ? "is-active" : ""}`}
                  style={{ ["--c" as string]: c.color }}
                  onClick={() => {
                    profile.setChar(idx);
                    client.setChar(idx);
                  }}
                  title={c.full}
                >
                  <Character char={idx} mood={profile.char === idx ? "happy" : "neutral"} />
                </button>
              ))}
            </div>
          </div>
          {snap.isHost ? (
            <Button variant="primary" size="lg" icon={<Play size={18} />} disabled={!minOk} onClick={() => client.updateMeta({ status: "playing" })}>
              {minOk ? "Empezar partida" : minPlayers === 2 ? "Esperando a tu rival" : `Esperando jugadores (mínimo ${minPlayers})`}
            </Button>
          ) : (
            <p className="muted room-wait">El anfitrión iniciará la partida cuando estén todos.</p>
          )}
        </section>
      </div>
      {amMember && meta.members.length > 1 && <RoomChat key={client.code} client={client} />}
    </RoomFrame>
  );
}

const STANDALONE =
  typeof navigator !== "undefined" &&
  (!!(navigator as Navigator & { standalone?: boolean }).standalone || matchMedia("(display-mode: standalone)").matches);
/** iPhone abre los links siempre en Safari: la app instalada (PWA) no los puede capturar ni abrir. */
const IOS_BROWSER = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent) && !STANDALONE;
const ANDROID_BROWSER = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) && !STANDALONE;

/** Android/Chrome puede decirnos si la PWA está instalada (ver related_applications en el manifest) */
function useAppInstalled() {
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
    if (!ANDROID_BROWSER || !nav.getInstalledRelatedApps) return;
    nav
      .getInstalledRelatedApps()
      .then((apps) => setInstalled(apps.length > 0))
      .catch(() => {});
  }, []);
  return installed;
}

/** Abre la sala con un intent de Android: si la app instalada atiende el link se abre ahí;
 *  si no, Chrome vuelve a esta misma página. */
function openInApp(code: string) {
  const url = new URL(`/sala/${code}`, location.origin);
  location.href = `intent://${url.host}${url.pathname}#Intent;scheme=https;S.browser_fallback_url=${encodeURIComponent(url.href)};end`;
}

const HINT_KEY = "saludplay.app-hint";

function RoomFrame({ children, code }: { children: React.ReactNode; code?: string }) {
  const nav = useNavigate();
  const installed = useAppInstalled();
  const [closed, setClosed] = useState(() => !!sessionStorage.getItem(HINT_KEY));
  const close = () => {
    sessionStorage.setItem(HINT_KEY, "1");
    setClosed(true);
  };
  const android = ANDROID_BROWSER && installed;
  const show = !!code && !closed && (IOS_BROWSER || android);
  return (
    <div className="room-page">
      <header className="container room-bar">
        <Button variant="ghost" size="sm" iconOnly icon={<ArrowLeft size={18} />} onClick={() => nav("/")} aria-label="Salir" />
        <Logo />
      </header>
      <div className="container">
        {show && (
          <div className="room-hint">
            <Smartphone size={18} />
            {android ? (
              <span>
                Tienes SaludPlay instalada. Juega desde la app; si no se abre, ábrela tú y en <strong>Unirse a sala</strong> escribe el código <strong>{code}</strong>.
              </span>
            ) : (
              <span>
                ¿Tienes SaludPlay en tu pantalla de inicio? iPhone abre los links en Safari. Puedes seguir aquí, o abrir la app y en <strong>Unirse a sala</strong> escribir el código <strong>{code}</strong>.
              </span>
            )}
            {android && (
              <Button size="sm" variant="primary" icon={<ExternalLink size={16} />} onClick={() => openInApp(code!)}>
                Abrir en la app
              </Button>
            )}
            <Button size="sm" variant="ghost" iconOnly icon={<X size={16} />} aria-label="Cerrar aviso" onClick={close} />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

function SharePanel({ code, title }: { code: string; title: string }) {
  const url = roomUrl(code);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (canvas.current) void QRCode.toCanvas(canvas.current, url, { margin: 1, width: 168, color: { dark: "#0b1220", light: "#ffffff" } });
  }, [url]);
  const text = `Únete a mi sala de ${title} en SaludPlay: ${url}`;
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="share">
      <canvas ref={canvas} className="share__qr" aria-label="Código QR de la sala" />
      <div className="stack" style={{ ["--gap" as string]: "8px" }}>
        <code className="share__url">{url}</code>
        <Button icon={copied ? <Check size={16} /> : <Copy size={16} />} onClick={copy}>
          {copied ? "Link copiado" : "Copiar link"}
        </Button>
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          <MessageCircle size={16} /> Enviar por WhatsApp
        </a>
        {"share" in navigator && (
          <Button variant="ghost" icon={<Share2 size={16} />} onClick={() => navigator.share({ title: "SaludPlay", text, url }).catch(() => {})}>
            Más opciones
          </Button>
        )}
      </div>
    </div>
  );
}
