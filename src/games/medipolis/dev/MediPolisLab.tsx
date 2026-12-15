import { useSearchParams } from "react-router-dom";
import { CircleHelp, Disc3 } from "lucide-react";
import MediPolisGame, { BoardTile, buildPath } from "../MediPolisGame";
import { Character } from "../Character";
import { Die } from "../Die";
import { createState, gridFor, tilesFor } from "../engine";
import { PACKS } from "@/core/content/packs";
import "../medipolis.css";
import "./lab.css";

/**
 * Herramienta de desarrollo (/dev/medipolis):
 *  - sin parámetros: partida contra bots sin iniciar sesión (para probar el tablero);
 *  - ?portada: escena 1280×800 con el tablero y los personajes reales del juego,
 *    para capturarla como public/covers/medipolis.webp.
 */
export default function MediPolisLab() {
  const [params] = useSearchParams();
  if (params.has("portada")) return <CoverScene />;
  return (
    <MediPolisGame
      packId="hematologia-basica"
      localPlayers={[
        { id: "yo", name: "Tú" },
        { id: "b1", name: "Bot Eri", bot: true },
        { id: "b2", name: "Bot Linfo", bot: true }
      ]}
      options={{ boardSize: params.get("size") ?? "large", chars: "0,1,4" }}
      onExit={() => history.back()}
    />
  );
}

/* ------------------------------------------------------------------ portada */

const TILT = 50;
const TURN = -32;
// personaje -> casilla donde está parado
const PAWNS: { char: number; pos: number; mood?: "happy" | "neutral" }[] = [
  { char: 0, pos: 25, mood: "happy" },
  { char: 1, pos: 9 },
  { char: 4, pos: 15, mood: "happy" },
  { char: 2, pos: 22 }
];

function CoverScene() {
  const size = "medium" as const;
  const grid = gridFor(size);
  const path = buildPath(grid);
  const tiles = tilesFor(size);
  const state = createState({ seed: 4, pack: PACKS[0], players: [{ id: "a", name: "A" }], boardSize: size });
  return (
    <div className="mpc">
      <div className="mpc__stage">
        <div
          className="mp-board mpc__board"
          style={{ gridTemplateColumns: `repeat(${grid}, 1fr)`, gridTemplateRows: `repeat(${grid}, 1fr)`, transform: `rotateX(${TILT}deg) rotateZ(${TURN}deg)` }}
        >
          {path.map(([r, c], i) => (
            <BoardTile key={i} index={i} tile={tiles[i]} state={state} occupied={PAWNS.some((p) => p.pos === i)} style={{ gridRow: r, gridColumn: c }} />
          ))}
          <div className="mp-center" style={{ gridRow: `2 / ${grid}`, gridColumn: `2 / ${grid}` }}>
            <div className="mp-center__brand">
              <h2>MediPolis</h2>
              <span>Carrera hacia el alta</span>
            </div>
            <div className="mp-center__decks">
              <div className="mp-deck mp-deck--q">
                <CircleHelp />
                <span>Pregunta</span>
              </div>
              <div className="mp-deck mp-deck--w">
                <Disc3 />
                <span>Ruleta</span>
              </div>
            </div>
          </div>
          <div className="mp-pawns">
            {PAWNS.map(({ char, pos, mood }) => {
              const [r, c] = path[pos];
              return (
                <div key={char} className="mp-pawn" style={{ width: `${150 / grid}%`, left: `${((c - 0.5) / grid) * 100}%`, top: `${((r - 0.3) / grid) * 100}%`, zIndex: r * 10 + c }}>
                  <div className="mp-pawn__shadow" />
                  <div className="mp-pawn__stand mpc__stand" style={{ transform: `rotateZ(${-TURN}deg) rotateX(${-TILT}deg)` }}>
                    <Character char={char} mood={mood ?? "neutral"} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mpc__die">
        <Die value={5} nonce={0} />
      </div>
    </div>
  );
}
