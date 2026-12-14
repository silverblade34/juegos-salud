import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, User, Users } from "lucide-react";
import type { GameDefinition } from "@/core/games/types";

/** Portada del juego: render 3D sobre un fondo con el color del juego; SVG si la imagen no carga. */
export function GameCoverArt({ game, eager }: { game: GameDefinition; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="cover-art" style={{ "--accent-game": game.accent } as CSSProperties}>
      {game.coverImage && !failed ? (
        <img src={game.coverImage} alt="" className="cover-art__img" loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} />
      ) : (
        <game.Cover className="cover-art__svg" />
      )}
    </div>
  );
}

export function GameCard({ game, size = "md" }: { game: GameDefinition; size?: "lg" | "md" | "sm" }) {
  const soon = game.status === "soon";
  const players = game.maxPlayers === 1 ? "1 jugador" : game.minPlayers === 1 ? `1–${game.maxPlayers}` : `${game.minPlayers}–${game.maxPlayers} jugadores`;
  const body = (
    <>
      <div className="gcard__cover">
        <GameCoverArt game={game} eager={size === "lg"} />
        <div className="gcard__tags">
          {game.modes.includes("group") && <span className="tag"><Users size={12} /> Grupal</span>}
          {game.modes.includes("solo") && <span className="tag"><User size={12} /> Individual</span>}
        </div>
      </div>
      <div className="gcard__body">
        <div className="gcard__title">
          <h3>{game.title}</h3>
          {soon ? <span className="tag tag--soon">Pronto</span> : <ArrowUpRight size={18} className="gcard__go" aria-hidden />}
        </div>
        <p className="muted">{game.tagline}</p>
        {size !== "sm" && <span className="gcard__meta">{players}</span>}
      </div>
    </>
  );
  const cls = `gcard gcard--${size}`;
  return soon ? (
    <div className={`${cls} is-soon`} aria-disabled>
      {body}
    </div>
  ) : (
    <Link to={game.direct ? `/jugar/${game.id}` : `/juego/${game.id}`} className={cls}>
      {body}
    </Link>
  );
}
