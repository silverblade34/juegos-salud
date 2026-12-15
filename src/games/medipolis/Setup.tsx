import { useState } from "react";
import { Play } from "lucide-react";
import type { LocalSetupProps } from "@/core/games/types";
import { useRoomIdentity } from "@/core/identity/roomIdentity";
import { PRICES } from "@/core/billing/pricing";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { PLAYER_COLORS, RULES } from "./engine";
import { Character, CHARACTERS } from "./Character";
import "./medipolis.css";

const BOT_NAMES = ["Dra. Vega", "Dr. Ríos", "Lic. Paz"];
export const BOT_SKILL = { 1: 0.45, 2: 0.65, 3: 0.85 } as const;

/** Configuración de MediPolis en este dispositivo: solo contra bots o en grupo pasando el celular */
export default function MediPolisSetup({ mode, onStart }: LocalSetupProps) {
  const identity = useRoomIdentity();
  const [n, setN] = useState(mode === "solo" ? 2 : 2);
  const [names, setNames] = useState<string[]>(() => [identity.name || "Jugador 1", "Jugador 2", "Jugador 3", "Jugador 4"]);
  const [rounds, setRounds] = useState<number>(RULES.defaultRounds);
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const solo = mode === "solo";

  const start = () => {
    const players = solo
      ? [{ id: "local-0", name: names[0].trim() || "Tú" }, ...Array.from({ length: n }, (_, i) => ({ id: `bot-${i}`, name: BOT_NAMES[i], bot: true }))]
      : Array.from({ length: n }, (_, i) => ({ id: `local-${i}`, name: names[i].trim() || `Jugador ${i + 1}` }));
    onStart(players, { rounds, botSkill: BOT_SKILL[level] });
  };

  return (
    <div className="stack" style={{ ["--gap" as string]: "18px" }}>
      {solo ? (
        <>
          <label className="mp-setup__slot" style={{ ["--c" as string]: PLAYER_COLORS[0] }}>
            <Character char={0} />
            <input className="input" value={names[0]} maxLength={16} aria-label="Tu nombre" onChange={(e) => setNames((p) => [e.target.value, ...p.slice(1)])} />
          </label>
          <div className="field">
            <span>Rivales controlados por la máquina</span>
            <Segmented value={n} onChange={setN} options={[1, 2, 3].map((v) => ({ value: v, label: `${v} ${v === 1 ? "bot" : "bots"}` }))} />
          </div>
          <div className="field">
            <span>Nivel de los bots</span>
            <Segmented<1 | 2 | 3> value={level} onChange={setLevel} options={[{ value: 1, label: "Interno" }, { value: 2, label: "Residente" }, { value: 3, label: "Especialista" }]} />
          </div>
          <div className="mp-setup__bots">
            {Array.from({ length: n }, (_, i) => (
              <span key={i} className="mp-chip" style={{ ["--c" as string]: PLAYER_COLORS[i + 1] }}>
                <Character char={i + 1} /> {BOT_NAMES[i]} · {CHARACTERS[i + 1].name}
              </span>
            ))}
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
              <label key={i} className="mp-setup__slot" style={{ ["--c" as string]: PLAYER_COLORS[i] }}>
                <Character char={i} />
                <input className="input" value={names[i]} maxLength={16} aria-label={`Nombre del jugador ${i + 1}`} onChange={(e) => setNames((p) => p.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
            ))}
          </div>
        </>
      )}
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
