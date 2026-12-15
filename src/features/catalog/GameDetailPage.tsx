import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bot, Coins, Link2, LogIn, Play, Sparkles } from "lucide-react";
import { getGame } from "@/core/games/registry";
import { PACKS } from "@/core/content/packs";
import { CAREERS, careerLabel } from "@/core/content/careers";
import type { CareerId } from "@/core/content/schema";
import { useProfile } from "@/core/identity/profile";
import { useRoomIdentity } from "@/core/identity/roomIdentity";
import { useWallet } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import { createRoom } from "@/core/rooms/api";
import { useSession } from "@/core/auth/session";
import { LoginModal } from "@/features/account/Login";
import { Button } from "@/ui/Button";
import { CostTag } from "@/ui/CostTag";
import { Segmented } from "@/ui/Segmented";
import { NameDialog } from "@/features/rooms/NameDialog";
import { GameCoverArt } from "./GameCard";
import "./catalog.css";

/** Carreras que tienen al menos un pack de preguntas */
const CAREERS_WITH_PACKS = CAREERS.filter((c) => PACKS.some((p) => p.careers.includes(c.id)));

export default function GameDetailPage() {
  const { gameId = "" } = useParams();
  const game = getGame(gameId);
  const nav = useNavigate();
  const profile = useRoomIdentity();
  const profileCareer = useProfile((s) => s.career);
  const setProfileCareer = useProfile((s) => s.setCareer);
  const balance = useWallet((s) => s.balance);
  const freeLeft = useWallet((s) => s.freeRoomsLeft());
  const defaultCareer: CareerId | null =
    profileCareer && CAREERS_WITH_PACKS.some((c) => c.id === profileCareer)
      ? profileCareer
      : gameId === "medipolis"
        ? "laboratorio-clinico"
        : null;
  const [career, setCareer] = useState<CareerId | null>(defaultCareer);
  const packs = useMemo(() => (career ? PACKS.filter((p) => p.careers.includes(career)) : PACKS), [career]);
  const [chosenPack, setPackId] = useState<string | undefined>(() => (gameId === "medipolis" ? "hematologia-basica" : undefined));
  const packId = chosenPack && packs.some((p) => p.id === chosenPack) ? chosenPack : packs[0]?.id;
  const [boardSize, setBoardSize] = useState<"small" | "medium" | "large">("large");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("hard");
  const [askName, setAskName] = useState(false);
  const [busy, setBusy] = useState(false);
  const signedIn = useSession((s) => s.status === "signed-in");
  const [login, setLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!game || game.status !== "available") {
    return (
      <div className="container detail">
        <p className="muted">Este juego aún no está disponible.</p>
        <Link to="/">Volver al inicio</Link>
      </div>
    );
  }

  const isGroup = game.modes.includes("group");
  const hasSoloVsBots = game.modes.includes("solo") && !!game.LocalSetup;
  const roomCost = freeLeft > 0 ? 0 : PRICES.groupRoom;
  const query = game.usesPacks && packId ? `pack=${packId}` : "";
  // sin cuenta se va igual a /jugar: ahí aparece el acceso con Google y luego se vuelve al juego
  const play = (modo: "solo" | "local", cost: number) =>
    signedIn && balance < cost ? nav("/creditos") : nav(`/jugar/${game.id}?${[query, `modo=${modo}`].filter(Boolean).join("&")}`);
  const short = (cost: number) => signedIn && balance < cost;

  const doCreateRoom = async (name = profile.name) => {
    if (!signedIn) {
      setLogin(true);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await createRoom({
      gameId: game.id,
      gameTitle: game.title,
      packId,
      options: game.id === "medipolis" ? { boardSize, difficulty } : undefined,
      maxPlayers: game.maxPlayers,
      host: { id: profile.id, name, char: profile.char }
    });
    setBusy(false);
    if (res.ok) nav(`/sala/${res.code}`);
    else setError(res.message);
  };

  const pickCareer = (c: CareerId | null) => {
    setCareer(c);
    if (c) setProfileCareer(c);
  };

  return (
    <div className="container detail">
      <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} onClick={() => nav("/")}>
        Juegos
      </Button>
      <div className="detail__grid">
        <div className="detail__cover">
          <GameCoverArt game={game} eager />
        </div>
        <div className="stack" style={{ ["--gap" as string]: "16px" }}>
          <span className="eyebrow">{isGroup && hasSoloVsBots ? "Solo o en grupo" : isGroup ? "Juego grupal" : "Juego individual"}</span>
          <h1>{game.title}</h1>
          <p className="muted">{game.description}</p>
          {game.careers !== "all" && (
            <div className="row" style={{ ["--gap" as string]: "6px" }}>
              {game.careers.map((c) => (
                <span key={c} className="badge">
                  {careerLabel(c)}
                </span>
              ))}
            </div>
          )}

          {game.usesPacks && (
            <>
              <div className="field">
                <span>Tu carrera</span>
                <div className="detail__chips">
                  <button className="chip" aria-pressed={career === null} onClick={() => pickCareer(null)}>
                    Todas
                  </button>
                  {CAREERS_WITH_PACKS.map((c) => (
                    <button key={c.id} className="chip" aria-pressed={career === c.id} onClick={() => pickCareer(c.id)}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="field">
                <span>Tema</span>
                <select className="input" value={packId} onChange={(e) => setPackId(e.target.value)}>
                  {packs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} · {p.questions.length} preguntas
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {isGroup || hasSoloVsBots ? (
            <div className="detail__modes">
              {!signedIn && (
                <div className="detail__beta">
                  <Sparkles size={18} />
                  <p>
                    <strong>Estamos en beta: juega gratis.</strong> Entra como invitado solo con un apodo y recibe {PRICES.welcomeCredits} créditos de regalo para probar todos los modos.
                  </p>
                </div>
              )}
              {hasSoloVsBots && (
                <div className="mode panel panel--pad">
                  <div className="row">
                    <Bot size={20} color="var(--violet)" />
                    <strong>{game.solo?.label ?? "Solo contra bots"}</strong>
                    <span className="spacer" />
                    <CostTag cost={PRICES.soloSession} />
                  </div>
                  <p className="muted">{game.solo?.blurb ?? "Juega contra 1 a 3 rivales de la máquina con el nivel que elijas."}</p>
                  <Button variant={isGroup ? "default" : "primary"} block icon={short(PRICES.soloSession) ? <Coins size={18} /> : <Play size={18} />} onClick={() => play("solo", PRICES.soloSession)}>
                    {short(PRICES.soloSession) ? "Recargar créditos" : game.solo ? "Empezar" : "Jugar solo"}
                  </Button>
                </div>
              )}
              {isGroup && (
                <div className="mode panel panel--pad">
                  <div className="row">
                    <Link2 size={20} color="var(--accent)" />
                    <strong>Sala online</strong>
                    <span className="spacer" />
                    <CostTag cost={roomCost} label="Gratis esta semana" />
                  </div>
                  <p className="muted">Comparte el link y cada uno juega desde su celular. Paga solo quien crea la sala; revanchas incluidas por {PRICES.roomDurationHours} h.</p>
                  {game.id === "medipolis" && (
                    <div className="stack" style={{ ["--gap" as string]: "10px", marginBottom: 4 }}>
                      <div className="field">
                        <span>Tamaño del tablero</span>
                        <Segmented
                          value={boardSize}
                          onChange={setBoardSize}
                          options={[
                            { value: "small", label: "Pequeño (24)" },
                            { value: "medium", label: "Mediano (28)" },
                            { value: "large", label: "Grande (36)" }
                          ]}
                        />
                      </div>
                      <div className="field">
                        <span>Dificultad de preguntas</span>
                        <Segmented
                          value={difficulty}
                          onChange={setDifficulty}
                          options={[
                            { value: "easy", label: "Fácil" },
                            { value: "medium", label: "Media" },
                            { value: "hard", label: "Difícil" }
                          ]}
                        />
                      </div>
                    </div>
                  )}
                  {!signedIn ? (
                    <Button variant="primary" block icon={<LogIn size={18} />} onClick={() => setLogin(true)}>
                      Entrar gratis y crear sala
                    </Button>
                  ) : balance >= roomCost ? (
                    <Button variant="primary" block disabled={busy} onClick={() => (!signedIn ? setLogin(true) : profile.name ? doCreateRoom() : setAskName(true))}>
                      {busy ? "Creando sala" : "Crear sala y compartir link"}
                    </Button>
                  ) : (
                    <Button variant="primary" block icon={<Coins size={18} />} onClick={() => nav("/creditos")}>
                      Recargar créditos
                    </Button>
                  )}
                  {error && <p className="error">{error}</p>}
                </div>
              )}
            </div>
          ) : (
            <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={() => nav(`/jugar/${game.id}${query ? `?${query}` : ""}`)}>
              Jugar
            </Button>
          )}
        </div>
      </div>
      {askName && (
        <NameDialog
          onDone={(name) => {
            setAskName(false);
            void doCreateRoom(name);
          }}
          onCancel={() => setAskName(false)}
        />
      )}
      {login && !signedIn && <LoginModal onClose={() => setLogin(false)} reason={`Estamos en beta: pon tu apodo y recibe ${PRICES.welcomeCredits} créditos gratis para crear una sala y jugar con tu grupo.`} />}
    </div>
  );
}
