import { useState } from "react";
import { Play } from "lucide-react";
import type { LocalSetupProps } from "@/core/games/types";
import type { CareerId } from "@/core/content/schema";
import { careerLabel } from "@/core/content/careers";
import { useProfile } from "@/core/identity/profile";
import { useRoomIdentity } from "@/core/identity/roomIdentity";
import { PRICES } from "@/core/billing/pricing";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { CASES } from "./cases";
import "./guardia.css";

const CAREERS: CareerId[] = ["medicina", "enfermeria", "obstetricia"];

/** Configuración de Guardia en este dispositivo: individual o equipo cooperativo pasando el celular */
export default function GuardiaSetup({ mode, onStart }: LocalSetupProps) {
  const identity = useRoomIdentity();
  const profileCareer = useProfile((s) => s.career);
  const [career, setCareer] = useState<CareerId | "all">(profileCareer && CAREERS.includes(profileCareer) ? profileCareer : "all");
  const [level, setLevel] = useState(0);
  const [count, setCount] = useState(3);
  const [realtime, setRealtime] = useState(true);
  const [n, setN] = useState(2);
  const [names, setNames] = useState<string[]>(() => [identity.name || "Jugador 1", "Jugador 2", "Jugador 3", "Jugador 4"]);
  const solo = mode === "solo";
  const available = CASES.filter((c) => career === "all" || c.careers.includes(career)).filter((c) => !level || c.level === level).length;

  const start = () => {
    const players = solo ? [{ id: "local-0", name: names[0].trim() || "Tú" }] : Array.from({ length: n }, (_, i) => ({ id: `local-${i}`, name: names[i].trim() || `Jugador ${i + 1}` }));
    onStart(players, { career, level, count, realtime });
  };

  return (
    <div className="stack" style={{ ["--gap" as string]: "18px" }}>
      {solo ? (
        <label className="field">
          <span>Tu nombre</span>
          <input className="input" value={names[0]} maxLength={16} onChange={(e) => setNames((p) => [e.target.value, ...p.slice(1)])} />
        </label>
      ) : (
        <>
          <div className="field">
            <span>Integrantes del equipo</span>
            <Segmented value={n} onChange={setN} options={[2, 3, 4].map((v) => ({ value: v, label: `${v}` }))} />
          </div>
          <div className="gd-setup__grid">
            {Array.from({ length: n }, (_, i) => (
              <input key={i} className="input" value={names[i]} maxLength={16} aria-label={`Nombre del integrante ${i + 1}`} onChange={(e) => setNames((p) => p.map((x, j) => (j === i ? e.target.value : x)))} />
            ))}
          </div>
        </>
      )}
      <div className="field">
        <span>Carrera</span>
        <Segmented<CareerId | "all"> value={career} onChange={setCareer} options={[{ value: "all", label: "Todas" }, ...CAREERS.map((c) => ({ value: c, label: careerLabel(c) }))]} />
      </div>
      <div className="field">
        <span>Dificultad</span>
        <Segmented value={level} onChange={setLevel} options={[{ value: 0, label: "Mixta" }, { value: 1, label: "Básica" }, { value: 2, label: "Intermedia" }, { value: 3, label: "Avanzada" }]} />
        {available < count && <small className="subtle">Hay {available} casos con este filtro: se completará con otros de tu carrera.</small>}
      </div>
      <div className="field">
        <span>Pacientes en la guardia</span>
        <Segmented value={count} onChange={setCount} options={[3, 5].map((v) => ({ value: v, label: `${v} pacientes` }))} />
      </div>
      <label className="gd-toggle">
        <input type="checkbox" checked={realtime} onChange={(e) => setRealtime(e.target.checked)} />
        <span>
          <strong>Reloj en tiempo real</strong>
          <small className="subtle">El paciente también empeora mientras piensas (1 minuto de juego cada 6 segundos).</small>
        </span>
      </label>
      <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={start}>
        Empezar guardia · {solo ? PRICES.soloSession : PRICES.localGroup} crédito
      </Button>
    </div>
  );
}
