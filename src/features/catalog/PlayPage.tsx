import { FunLoader } from "@/ui/mascot/FunLoader";
import { NotFound } from "@/ui/mascot/NotFound";
import { Suspense, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { getGame } from "@/core/games/registry";
import type { GameOptions, LocalMode, LocalPlayer } from "@/core/games/types";
import { chargeCredits } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import { getPack } from "@/core/content/packs";
import { Button } from "@/ui/Button";
import "./catalog.css";

/** Juego en este dispositivo: individual (contra bots) o grupal pasando el celular */
export default function PlayPage() {
  const { gameId = "" } = useParams();
  const [params] = useSearchParams();
  const packId = params.get("pack") ?? undefined;
  const nav = useNavigate();
  const game = getGame(gameId);
  const [session, setSession] = useState<{ players: LocalPlayer[]; options?: GameOptions } | null>(null);

  if (!game?.Component) return <NotFound title="Este juego no existe (todavía)" text="Revisa el link o elige otro juego del catálogo." />;
  const exit = () => nav(game.direct ? "/" : `/juego/${game.id}`);
  const mode: LocalMode = params.get("modo") === "solo" ? "solo" : "local";

  // los juegos con su propio menú (direct) cobran dentro; los demás pasan por la configuración
  if (game.LocalSetup && !session) {
    const Setup = game.LocalSetup;
    const cost = mode === "solo" ? PRICES.soloSession : PRICES.localGroup;
    const pack = packId ? getPack(packId) : undefined;
    const start = async (players: LocalPlayer[], options?: GameOptions) => {
      if (!(await chargeCredits(cost, `${game.title} · ${mode === "solo" ? (game.solo?.label ?? "Solo contra bots") : "Mismo dispositivo"}`, mode === "solo" ? "solo" : "local"))) {
        nav("/creditos");
        return;
      }
      setSession({ players, options });
    };
    return (
      <div className="container play-setup">
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} onClick={exit}>
          {game.title}
        </Button>
        <div className="panel panel--pad">
          <h2 style={{ marginBottom: pack ? 4 : 18 }}>{mode === "solo" ? (game.solo ? game.solo.label : "Juega contra la máquina") : "¿Quiénes juegan?"}</h2>
          {pack && <p className="muted" style={{ marginBottom: 18 }}>{pack.title}</p>}
          <Suspense fallback={null}>
            <Setup mode={mode} onStart={start} packId={packId} />
          </Suspense>
        </div>
      </div>
    );
  }

  const Game = game.Component;
  return (
    <Suspense fallback={<FunLoader full />}>
      <Game packId={packId} localPlayers={session?.players} options={session?.options} onExit={exit} />
    </Suspense>
  );
}
