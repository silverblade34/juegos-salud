import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Gamepad2, Gift, Smartphone, Sparkles, Users } from "lucide-react";
import { GAMES } from "@/core/games/registry";
import { CAREERS } from "@/core/content/careers";
import { useProfile } from "@/core/identity/profile";
import type { GameMode } from "@/core/games/types";
import { useSession } from "@/core/auth/session";
import { useWallet } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import { openLogin } from "@/features/account/loginPrompt";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { Mascot, type MascotMood } from "@/ui/mascot/Mascot";
import { GameCard } from "./GameCard";
import "./catalog.css";
import "./home.css";

type Filter = "all" | GameMode;

/** Lo que dice Pulsito en el globo del hero, rotando */
const TIPS: { text: string; mood: MascotMood }[] = [
  { text: "¡Hola! Soy Pulsito 💓", mood: "wave" },
  { text: "¿Un caso clínico rápido?", mood: "think" },
  { text: "¡Juega con tu grupo!", mood: "happy" },
  { text: "206 huesos te esperan 🦴", mood: "idle" },
  { text: "¿Microscopio o guardia?", mood: "think" }
];

/** Íconos pixelados que flotan alrededor de la mascota */
function PixelIcon({ kind }: { kind: "pill" | "cross" | "bone" | "drop" | "star" }) {
  const maps: Record<string, { px: string[]; c: Record<string, string> }> = {
    pill: { px: [".aabb.", "aaabbb", "aaabbb", ".aabb."], c: { a: "#f4606f", b: "#e2e8f0" } },
    cross: { px: [".aa.", "aaaa", "aaaa", ".aa."], c: { a: "#2dd4bf" } },
    bone: { px: ["a....a", "aaaaaa", "aaaaaa", "a....a"], c: { a: "#f1e7d0" } },
    drop: { px: ["..a..", ".aaa.", "aaaaa", "aaaaa", ".aaa."], c: { a: "#38bdf8" } },
    star: { px: ["..a..", "aaaaa", ".aaa.", "a...a"], c: { a: "#fbbf24" } }
  };
  const m = maps[kind];
  const w = m.px[0].length;
  return (
    <svg viewBox={`0 0 ${w} ${m.px.length}`} width={w * 5} height={m.px.length * 5} shapeRendering="crispEdges" aria-hidden>
      {m.px.flatMap((row, y) => [...row].map((ch, x) => (m.c[ch] ? <rect key={`${x}${y}`} x={x} y={y} width="1" height="1" fill={m.c[ch]} /> : null)))}
    </svg>
  );
}

function HeroStage() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % TIPS.length), 3400);
    return () => clearInterval(t);
  }, []);
  const tip = TIPS[i];
  return (
    <div className="stage" aria-hidden>
      <div className="stage__glow" />
      <div className="stage__float stage__float--1">
        <PixelIcon kind="pill" />
      </div>
      <div className="stage__float stage__float--2">
        <PixelIcon kind="cross" />
      </div>
      <div className="stage__float stage__float--3">
        <PixelIcon kind="bone" />
      </div>
      <div className="stage__float stage__float--4">
        <PixelIcon kind="drop" />
      </div>
      <div className="stage__float stage__float--5">
        <PixelIcon kind="star" />
      </div>
      <div className="stage__hero">
        <div key={i} className="stage__bubble">
          {tip.text}
        </div>
        <Mascot mood={tip.mood} size={230} title="" />
        <div className="stage__floor" />
      </div>
    </div>
  );
}

export default function HomePage() {
  const { career, setCareer } = useProfile();
  const [code, setCode] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const nav = useNavigate();
  const status = useSession((s) => s.status);
  const account = useSession((s) => s.account);
  const balance = useWallet((s) => s.balance);
  const visible = GAMES.filter((g) => (!career || g.careers === "all" || g.careers.includes(career)) && (filter === "all" || g.modes.includes(filter)));
  const available = visible.filter((g) => g.status === "available");
  const soon = visible.filter((g) => g.status === "soon");
  const toGames = () => document.getElementById("juegos")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const first = account?.name.split(" ")[0];

  return (
    <div className="home">
      <section className="hero container">
        <div className="hero__copy">
          <span className="hero__chip">
            <Sparkles size={14} /> Ciencias de la salud, en modo juego
          </span>
          <h1>
            Estudia jugando.
            <br />
            <span className="hero__mark">Aprueba sonriendo.</span>
          </h1>
          <p className="hero__lead">
            Casos clínicos, microscopio, huesos en 3D y juegos de tablero para repasar lo que ves en clase. Solo o con tu grupo, desde el
            celular.
          </p>

          {status === "signed-in" ? (
            <div className="hero__hello">
              <Mascot mood="happy" size={44} title="" />
              <div>
                <strong>¡Hola, {first}!</strong>
                <span>
                  Tienes <b>{balance} créditos</b> para jugar hoy.
                </span>
              </div>
            </div>
          ) : (
            <button className="hero__gift" onClick={() => openLogin()}>
              <Gift size={20} />
              <span>
                <strong>Entra con Google y recibe {PRICES.welcomeCredits} créditos</strong>
                <small>+{PRICES.dailyBonus} de regalo cada día que vuelves</small>
              </span>
              <ArrowRight size={18} />
            </button>
          )}

          <div className="hero__ctas">
            <Button variant="primary" size="lg" icon={<Gamepad2 size={18} />} onClick={toGames}>
              ¡A jugar!
            </Button>
            <form
              className="hero__join"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) nav(`/sala/${code.trim().toUpperCase()}`);
              }}
            >
              <input className="input" placeholder="Código de sala" value={code} maxLength={8} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label="Código de sala" />
              <Button type="submit" icon={<ArrowRight size={18} />} disabled={!code.trim()} aria-label="Unirme a la sala">
                Unirme
              </Button>
            </form>
          </div>
        </div>
        <HeroStage />
      </section>

      <section className="steps container" aria-label="Cómo funciona">
        {[
          { mood: "wave" as const, n: 1, title: "Entra con Google", text: `Tu cuenta nace con ${PRICES.welcomeCredits} créditos de regalo.`, icon: <Gift size={16} /> },
          { mood: "think" as const, n: 2, title: "Elige tu juego", text: "Guardia, microscopio, huesos o tablero.", icon: <Gamepad2 size={16} /> },
          { mood: "happy" as const, n: 3, title: "Solo o con tu grupo", text: "Comparte el código y entran desde su celular.", icon: <Users size={16} /> }
        ].map((s) => (
          <article key={s.n} className="step">
            <Mascot mood={s.mood} size={64} title="" />
            <div>
              <span className="step__n">
                {s.icon} Paso {s.n}
              </span>
              <h3>{s.title}</h3>
              <p className="muted">{s.text}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="catalog container" id="juegos">
        <header className="catalog__head">
          <div>
            <span className="eyebrow">Catálogo</span>
            <h2>Elige tu juego</h2>
          </div>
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
            {available.map((g, i) => (
              <div key={g.id} className="pop-in" style={{ animationDelay: `${i * 70}ms` }}>
                <GameCard game={g} size="lg" />
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            <Mascot mood="think" size={80} title="" />
            <p className="muted">Aún no hay juegos con este filtro. ¡Prueba otra carrera!</p>
          </div>
        )}
      </section>

      {soon.length > 0 && (
        <section className="catalog container">
          <header className="catalog__head">
            <div>
              <span className="eyebrow">En el laboratorio</span>
              <h2>Próximamente</h2>
            </div>
          </header>
          <div className="grid grid--sm">
            {soon.map((g) => (
              <GameCard key={g.id} game={g} size="sm" />
            ))}
          </div>
        </section>
      )}

      <section className="container">
        <div className="cta-band">
          <Mascot mood="run" size={84} title="" className="cta-band__mascot" />
          <div>
            <h2>¿Tu grupo de estudio ya está listo?</h2>
            <p className="muted">
              <Smartphone size={15} style={{ verticalAlign: -2 }} /> Crea una sala, comparte el código y repasen juntos en 10 minutos.
            </p>
          </div>
          <Button variant="primary" size="lg" icon={<Users size={18} />} onClick={toGames}>
            Crear una sala
          </Button>
        </div>
      </section>
    </div>
  );
}
