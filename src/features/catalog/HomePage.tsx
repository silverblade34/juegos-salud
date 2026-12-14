import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { GAMES } from "@/core/games/registry";
import { CAREERS } from "@/core/content/careers";
import { useProfile } from "@/core/identity/profile";
import type { GameMode } from "@/core/games/types";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { GameCard } from "./GameCard";
import "./catalog.css";

type Filter = "all" | GameMode;

export default function HomePage() {
  const { career, setCareer } = useProfile();
  const [code, setCode] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const nav = useNavigate();
  const visible = GAMES.filter((g) => (!career || g.careers === "all" || g.careers.includes(career)) && (filter === "all" || g.modes.includes(filter)));
  const available = visible.filter((g) => g.status === "available");
  const soon = visible.filter((g) => g.status === "soon");

  return (
    <div className="container home">
      <section className="hero">
        <div className="hero__copy">
          <span className="eyebrow">Ciencias de la salud</span>
          <h1>Estudia jugando, solo o con tu grupo.</h1>
          <p className="muted">
            Juegos de tablero, microscopía y casos clínicos para practicar lo que ves en clase. Crea una sala, comparte el link y tus compañeros
            entran desde su celular.
          </p>
          <form
            className="hero__join"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) nav(`/sala/${code.trim().toUpperCase()}`);
            }}
          >
            <input className="input" placeholder="Código de sala" value={code} maxLength={8} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="Código de sala" />
            <Button variant="primary" type="submit" icon={<ArrowRight size={18} />} disabled={!code.trim()}>
              Unirme
            </Button>
          </form>
        </div>
        <img className="hero__art" src="/covers/microscopio.webp" alt="" aria-hidden />
      </section>

      <section className="catalog">
        <header className="catalog__head">
          <h2>Juegos</h2>
          <Segmented<Filter>
            label="Tipo de juego"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Todos" },
              { value: "group", label: "Grupales" },
              { value: "solo", label: "Individuales" }
            ]}
          />
        </header>
        <div className="careers" role="group" aria-label="Filtrar por carrera">
          <button className="chip" aria-pressed={career === null} onClick={() => setCareer(null)}>
            Todas las carreras
          </button>
          {CAREERS.map((c) => (
            <button key={c.id} className="chip" aria-pressed={career === c.id} onClick={() => setCareer(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        {available.length > 0 ? (
          <div className="grid grid--lg">
            {available.map((g) => (
              <GameCard key={g.id} game={g} size="lg" />
            ))}
          </div>
        ) : (
          <p className="muted">Aún no hay juegos disponibles con este filtro.</p>
        )}
      </section>

      {soon.length > 0 && (
        <section className="catalog">
          <header className="catalog__head">
            <h2>Próximamente</h2>
          </header>
          <div className="grid grid--sm">
            {soon.map((g) => (
              <GameCard key={g.id} game={g} size="sm" />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
