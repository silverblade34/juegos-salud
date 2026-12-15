import { useState } from "react";
import { Play } from "lucide-react";
import type { LocalSetupProps } from "@/core/games/types";
import { useRoomIdentity } from "@/core/identity/roomIdentity";
import { PRICES } from "@/core/billing/pricing";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { PLAYER_COLORS, RULES, type BoardSize, type QuestionDifficulty } from "./engine";
import { Character, CHARACTERS } from "./Character";
import "./medipolis.css";

const BOT_NAMES = ["Dra. Vega", "Dr. Ríos", "Lic. Paz"];
export const BOT_SKILL = { 1: 0.35, 2: 0.52, 3: 0.72 } as const;

/** Configuración de MediPolis en este dispositivo: solo contra bots o en grupo pasando el celular */
export default function MediPolisSetup({ mode, onStart }: LocalSetupProps) {
  const identity = useRoomIdentity();
  const [n, setN] = useState(mode === "solo" ? 2 : 2);
  const [names, setNames] = useState<string[]>(() => [identity.name || "Jugador 1", "Jugador 2", "Jugador 3", "Jugador 4"]);
  const [chars, setChars] = useState<number[]>([0, 1, 2, 3]);
  const [rounds, setRounds] = useState<number>(RULES.defaultRounds);
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const [boardSize, setBoardSize] = useState<BoardSize>("large");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>("hard");
  const solo = mode === "solo";

  // en modo solo, los bots eligen avatares distintos al del jugador
  const botChars = CHARACTERS.map((_, idx) => idx).filter((idx) => idx !== chars[0]);

  const start = () => {
    const players = solo
      ? [{ id: "local-0", name: names[0].trim() || "Tú" }, ...Array.from({ length: n }, (_, i) => ({ id: `bot-${i}`, name: BOT_NAMES[i], bot: true }))]
      : Array.from({ length: n }, (_, i) => ({ id: `local-${i}`, name: names[i].trim() || `Jugador ${i + 1}` }));
    const chosenChars = solo ? [chars[0], ...botChars.slice(0, n)] : chars.slice(0, n);
    onStart(players, { rounds, botSkill: BOT_SKILL[level], boardSize, difficulty, chars: chosenChars.join(",") });
  };

  return (
    <div className="stack" style={{ ["--gap" as string]: "18px" }}>
      {solo ? (
        <>
          <label className="mp-setup__slot" style={{ ["--c" as string]: PLAYER_COLORS[0] }}>
            <Character char={chars[0]} />
            <input className="input" value={names[0]} maxLength={16} aria-label="Tu nombre" onChange={(e) => setNames((p) => [e.target.value, ...p.slice(1)])} />
          </label>
          <div className="field">
            <span>Elige tu avatar · {CHARACTERS[chars[0]].full}</span>
            <div className="mp-avatars" role="radiogroup" aria-label="Elige tu avatar">
              {CHARACTERS.map((c, idx) => (
                <button
                  key={c.name}
                  type="button"
                  role="radio"
                  aria-checked={chars[0] === idx}
                  className={`mp-avatar-btn ${chars[0] === idx ? "is-active" : ""}`}
                  style={{ ["--c" as string]: c.color }}
                  onClick={() => setChars((p) => [idx, ...p.slice(1)])}
                  title={c.full}
                >
                  <Character char={idx} mood={chars[0] === idx ? "happy" : "neutral"} />
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span>Rivales controlados por la máquina</span>
            <Segmented value={n} onChange={setN} options={[1, 2, 3].map((v) => ({ value: v, label: `${v} ${v === 1 ? "bot" : "bots"}` }))} />
          </div>
          <div className="field">
            <span>Nivel de los bots</span>
            <Segmented<1 | 2 | 3> value={level} onChange={setLevel} options={[{ value: 1, label: "Interno" }, { value: 2, label: "Residente" }, { value: 3, label: "Especialista" }]} />
          </div>
          <div className="mp-setup__bots">
            {Array.from({ length: n }, (_, i) => {
              const bc = botChars[i];
              return (
                <span key={i} className="mp-chip" style={{ ["--c" as string]: PLAYER_COLORS[i + 1] }}>
                  <Character char={bc} /> {BOT_NAMES[i]} · {CHARACTERS[bc].name}
                </span>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="field">
            <span>Jugadores en este dispositivo</span>
            <Segmented value={n} onChange={setN} options={[2, 3, 4].map((v) => ({ value: v, label: `${v} jugadores` }))} />
          </div>
          <div className="mp-setup__grid">
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="mp-setup__card" style={{ ["--c" as string]: PLAYER_COLORS[i] }}>
                <label className="mp-setup__slot" style={{ ["--c" as string]: PLAYER_COLORS[i] }}>
                  <Character char={chars[i]} />
                  <input className="input" value={names[i]} maxLength={16} aria-label={`Nombre del jugador ${i + 1}`} onChange={(e) => setNames((p) => p.map((x, j) => (j === i ? e.target.value : x)))} />
                </label>
                <div className="mp-avatars mp-avatars--mini" role="radiogroup" aria-label={`Avatar de ${names[i] || `Jugador ${i + 1}`}`}>
                  {CHARACTERS.map((c, idx) => (
                    <button
                      key={c.name}
                      type="button"
                      role="radio"
                      aria-checked={chars[i] === idx}
                      className={`mp-avatar-btn ${chars[i] === idx ? "is-active" : ""}`}
                      style={{ ["--c" as string]: c.color }}
                      onClick={() => setChars((p) => p.map((x, j) => (j === i ? idx : x)))}
                      title={c.full}
                    >
                      <Character char={idx} mood={chars[i] === idx ? "happy" : "neutral"} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="field">
        <span>Tamaño del tablero</span>
        <Segmented<BoardSize>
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
        <Segmented<QuestionDifficulty>
          value={difficulty}
          onChange={setDifficulty}
          options={[
            { value: "easy", label: "Fácil" },
            { value: "medium", label: "Media" },
            { value: "hard", label: "Difícil" }
          ]}
        />
      </div>
      <div className="field">
        <span>Duración</span>
        <Segmented value={rounds} onChange={setRounds} options={[12, 16, 20].map((v) => ({ value: v, label: `Máx. ${v} rondas` }))} />
      </div>
      <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={start}>
        Empezar partida · {solo ? PRICES.soloSession : PRICES.localGroup} crédito
      </Button>
    </div>
  );
}
