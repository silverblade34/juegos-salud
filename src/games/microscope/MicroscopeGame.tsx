import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BookOpen, CheckCircle2, ChevronRight, ClipboardList, Eye, FileText, Hand, Layers, ListChecks, RotateCcw, Shuffle, Stethoscope, Target, Trophy, X, XCircle } from "lucide-react";
import type { GameProps } from "@/core/games/types";
import type { CareerId } from "@/core/content/schema";
import { CAREERS } from "@/core/content/careers";
import { useNavigate } from "react-router-dom";
import { useProfile } from "@/core/identity/profile";
import { chargeCredits } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import { CostTag } from "@/ui/CostTag";
import { Rng, randomSeed } from "@/core/rng";
import { sfx } from "@/core/audio/sfx";
import { OcularView, type Magnification } from "@/features/histology/OcularView";
import { AREAS, SPECIMENS, areaLabel, getSpecimen, type Specimen, type SpecimenArea } from "@/features/histology/specimens";
import { Button } from "@/ui/Button";
import { OptionList } from "@/ui/OptionList";
import { Dial } from "@/ui/Dial";
import { Sheet } from "@/ui/Sheet";
import { Segmented } from "@/ui/Segmented";
import { PARTS, OBJECTIVES, type PartId } from "./parts";
import { CASES, type ClinicalCase } from "./cases";
import "./microscope.css";

const Microscope3D = lazy(() => import("./Microscope3D").then((m) => ({ default: m.Microscope3D })));

const ROUNDS = 10;
const CASE_ROUNDS = 5;
const MAGS: Magnification[] = [10, 40, 100];

/* --------------------------------------------------------- configuración */

type Level = 0 | 1 | 2 | 3;
interface Setup {
  career: CareerId | null;
  area: SpecimenArea | null;
  level: Level;
}
const SETUP_KEY = "saludplay.mic.setup.v1";
const SEEN_KEY = "saludplay.mic.seen.v1";

const loadJson = <T,>(key: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "") as T;
  } catch {
    return fallback;
  }
};

/** Muestras vistas recientemente: se priorizan las que el estudiante aún no vio */
const markSeen = (ids: string[]) => {
  const prev = loadJson<string[]>(SEEN_KEY, []).filter((id) => !ids.includes(id));
  localStorage.setItem(SEEN_KEY, JSON.stringify([...ids, ...prev].slice(0, Math.floor(SPECIMENS.length * 0.7))));
};

const CAREERS_WITH_SAMPLES = CAREERS.filter((c) => SPECIMENS.some((s) => s.careers.includes(c.id)));

function specimenPool(cfg: Setup) {
  return SPECIMENS.filter((s) => (!cfg.career || s.careers.includes(cfg.career)) && (!cfg.area || s.area === cfg.area) && (!cfg.level || s.level === cfg.level));
}
function casePool(cfg: Setup) {
  return CASES.filter(
    (c) =>
      (!cfg.career || c.careers.includes(cfg.career)) &&
      (!cfg.area || c.slides.some((sl) => getSpecimen(sl.specimenId).area === cfg.area)) &&
      (!cfg.level || c.level === cfg.level)
  );
}

/* ------------------------------------------------------------- rondas */

interface Slide {
  specimenId: string;
  label: string;
  seed: number;
  focus: number;
}
interface Round {
  kind: "specimen" | "case";
  case?: ClinicalCase;
  slides: Slide[];
  options: string[];
  answer: number;
}
interface Result {
  title: string;
  detail: string;
  correct: boolean;
  points: number;
}

/** Plano de enfoque de las láminas: todas tienen un grosor parecido, así al cambiar de lámina
 *  solo hace falta un retoque con el micrométrico (como en un microscopio real). */
const SLIDE_FOCUS = 0.55;
const SLIDE_FOCUS_JITTER = 0.008;
const slideFor = (sp: Specimen, label: string, rng: Rng): Slide => ({
  specimenId: sp.id,
  label,
  seed: rng.int(1e9),
  focus: SLIDE_FOCUS + (rng.next() * 2 - 1) * SLIDE_FOCUS_JITTER
});

function buildSpecimenRounds(seed: number, pool: Specimen[]): Round[] {
  if (!pool.length) return [];
  const rng = new Rng(seed);
  const seen = new Set(loadJson<string[]>(SEEN_KEY, []));
  let order = [...rng.shuffle(pool.filter((s) => !seen.has(s.id))), ...rng.shuffle(pool.filter((s) => seen.has(s.id)))];
  return order.slice(0, Math.min(ROUNDS, pool.length)).map((sp) => {
    // distractores del mismo área primero: obliga a mirar de verdad
    const same = SPECIMENS.filter((s) => s.id !== sp.id && s.area === sp.area && s.name !== sp.name);
    const other = SPECIMENS.filter((s) => s.area !== sp.area);
    const opts = rng.shuffle([sp, ...[...rng.shuffle(same), ...rng.shuffle(other)].slice(0, 3)]);
    return { kind: "specimen", slides: [slideFor(sp, `${areaLabel(sp.area)} · ${sp.stain}`, rng)], options: opts.map((o) => o.name), answer: opts.indexOf(sp) };
  });
}

function buildCaseRounds(seed: number, pool: ClinicalCase[]): Round[] {
  const rng = new Rng(seed);
  return rng
    .shuffle(pool)
    .slice(0, CASE_ROUNDS)
    .map((c) => {
      const order = rng.shuffle(c.options.map((_, i) => i));
      return {
        kind: "case",
        case: c,
        slides: c.slides.map((sl) => slideFor(getSpecimen(sl.specimenId), sl.label, rng)),
        options: order.map((i) => c.options[i]),
        answer: order.indexOf(c.answer)
      };
    });
}

/* --------------------------------------------------------------- óptica */

/** Más aumento = menor profundidad de campo = enfoque más exigente */
const SENSITIVITY: Record<Magnification, number> = { 10: 40, 40: 95, 100: 150 };
const PARFOCAL_SHIFT: Record<Magnification, number> = { 10: 0, 40: 0.025, 100: 0.045 };
/** Desenfoque progresivo: cerca del foco es lineal y lejos se satura suave, así cada giro se nota */
const blurFor = (stage: number, target: number, mag: Magnification) => 14 * Math.tanh((Math.abs(stage - (target + PARFOCAL_SHIFT[mag])) * SENSITIVITY[mag]) / 14);
/** Margen de enfoque aceptado como "nítido" (en unidades de blurFor) */
const FOCUS_TOLERANCE = 0.9;
/** Nitidez 0..100 que se muestra en vivo en el ocular */
const sharpnessOf = (blur: number) => Math.round(100 * Math.max(0, 1 - blur / 14) ** 1.4);

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

type Mode = "menu" | "play" | "atlas" | "summary";
type PlayKind = "challenge" | "cases";

export default function MicroscopeGame({ onExit }: GameProps) {
  const nav = useNavigate();
  const profileCareer = useProfile((s) => s.career);
  const [setup, setSetupState] = useState<Setup>(() => {
    const saved = loadJson<Setup | null>(SETUP_KEY, null);
    if (saved) return saved;
    const career = profileCareer && CAREERS_WITH_SAMPLES.some((c) => c.id === profileCareer) ? profileCareer : null;
    return { career, area: null, level: 0 };
  });
  const setSetup = (patch: Partial<Setup>) =>
    setSetupState((s) => {
      const next = { ...s, ...patch };
      localStorage.setItem(SETUP_KEY, JSON.stringify(next));
      return next;
    });
  const pool = useMemo(() => specimenPool(setup), [setup]);
  const cases = useMemo(() => casePool(setup), [setup]);

  const [mode, setMode] = useState<Mode>("menu");
  const [kind, setKind] = useState<PlayKind>("challenge");
  const [rounds, setRounds] = useState<Round[]>([]);
  const [idx, setIdx] = useState(0);
  const [slide, setSlide] = useState(0);
  const [mag, setMag] = useState<Magnification>(10);
  const [stage, setStage] = useState(0.2);
  const [light, setLight] = useState(0.7);
  const [part, setPart] = useState<PartId | null>(null);
  const [lensOpen, setLensOpen] = useState(false);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [roundStart, setRoundStart] = useState(Date.now());
  const [atlasId, setAtlasId] = useState(SPECIMENS[0].id);
  const [atlasSeed, setAtlasSeed] = useState(randomSeed);
  const [coach, setCoach] = useState(true);
  const revolverAcc = useRef(0);

  const round: Round | undefined = rounds[idx];
  const playing = mode === "play" || mode === "atlas";
  const current = mode === "atlas" ? { specimenId: atlasId, seed: atlasSeed, focus: SLIDE_FOCUS, label: "" } : round?.slides[slide];
  const specimenId = playing && current ? current.specimenId : null;
  const fieldSeed = current?.seed ?? 0;
  const rawBlur = specimenId && current ? blurFor(stage, current.focus, mag) : 0;
  const inFocus = rawBlur < FOCUS_TOLERANCE;
  // Dentro de la tolerancia la imagen se dibuja realmente nítida (sin desenfoque residual)
  const blur = Math.max(0, rawBlur - FOCUS_TOLERANCE);
  const sharpness = sharpnessOf(blur);
  const sp = specimenId ? getSpecimen(specimenId) : null;
  const total = rounds.length;

  const score = results.reduce((a, r) => a + r.points, 0);
  let streak = 0;
  for (let i = results.length - 1; i >= 0 && results[i].correct; i--) streak++;

  /** Prepara la vista para una ronda nueva sin tocar aumento, enfoque ni luz */
  const resetView = () => {
    setPart(null);
    setLensOpen(false);
    setAnswerOpen(false);
    setSlide(0);
    setRoundStart(Date.now());
  };
  /** Al empezar una partida o el atlas el microscopio arranca desenfocado en 10x */
  const resetOptics = () => {
    setMag(10);
    setStage(0.2);
    resetView();
  };

  const start = async (k: PlayKind) => {
    const seed = randomSeed();
    const r = k === "challenge" ? buildSpecimenRounds(seed, pool) : buildCaseRounds(seed, cases);
    if (!r.length) return;
    if (!(await chargeCredits(PRICES.soloSession, `Microscopio · ${k === "challenge" ? "Desafío" : "Casos clínicos"}`))) {
      nav("/creditos");
      return;
    }
    setKind(k);
    setRounds(r);
    setIdx(0);
    setResults([]);
    setChosen(null);
    resetOptics();
    setStoryOpen(k === "cases");
    setMode("play");
  };

  const openAtlas = () => {
    resetOptics();
    if (pool.length && !pool.some((s) => s.id === atlasId)) setAtlasId(pool[0].id);
    setMode("atlas");
  };

  const changeMag = useCallback((dir: 1 | -1) => {
    setMag((m) => MAGS[(MAGS.indexOf(m) + dir + MAGS.length) % MAGS.length]);
    sfx.click();
    if ("vibrate" in navigator) navigator.vibrate?.(12);
  }, []);

  const turn = useCallback(
    (p: PartId, turns: number) => {
      if (p === "macro") setStage((s) => clamp(s + turns * 0.22));
      else if (p === "micro") setStage((s) => clamp(s + turns * 0.018));
      else if (p === "luz") setLight((l) => clamp(l + turns * 0.45, 0.1, 1));
      else if (p === "revolver") {
        revolverAcc.current += turns;
        if (Math.abs(revolverAcc.current) > 0.3) {
          changeMag(revolverAcc.current > 0 ? 1 : -1);
          revolverAcc.current = 0;
        }
      }
    },
    [changeMag]
  );

  const selectPart = useCallback((p: PartId | null) => {
    setPart(p);
    setCoach(false);
    if (p === "ocular") setLensOpen(true);
  }, []);

  const changeSlide = (i: number) => {
    if (i === slide) return;
    setSlide(i);
    sfx.click();
  };

  const choose = (i: number) => {
    if (chosen !== null || !round) return;
    const ok = i === round.answer;
    const seconds = (Date.now() - roundStart) / 1000;
    const base = round.kind === "case" ? 150 : 100;
    const points = ok ? base + Math.max(0, Math.round((round.kind === "case" ? 120 : 60) - seconds)) + streak * 10 : 0;
    setChosen(i);
    const title = round.kind === "case" ? round.case!.title : getSpecimen(round.slides[0].specimenId).name;
    const detail = round.kind === "case" ? round.case!.options[round.case!.answer] : getSpecimen(round.slides[0].specimenId).hint;
    setResults((r) => [...r, { title, detail, correct: ok, points }]);
    markSeen(round.slides.map((s) => s.specimenId));
    (ok ? sfx.ok : sfx.bad)();
  };

  const next = () => {
    if (idx + 1 >= total) {
      sfx.win();
      setAnswerOpen(false);
      setMode("summary");
      return;
    }
    setIdx(idx + 1);
    setChosen(null);
    resetView(); // se conservan aumento, enfoque y luz de la ronda anterior
    if (kind === "cases") setStoryOpen(true);
  };

  useEffect(() => {
    if (!playing) return;
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      if (e.key === "1") setMag(10);
      if (e.key === "2") setMag(40);
      if (e.key === "3") setMag(100);
      if (e.key === "ArrowUp") turn("micro", 0.25);
      if (e.key === "ArrowDown") turn("micro", -0.25);
      if (e.key === "o") setLensOpen((v) => !v);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [playing, turn]);

  /* ------------------------------------------------------------- menú */
  if (mode === "menu") {
    const careerPool = SPECIMENS.filter((s) => !setup.career || s.careers.includes(setup.career));
    const areas = AREAS.map((a) => ({ ...a, n: careerPool.filter((s) => s.area === a.id).length })).filter((a) => a.n > 0);
    return (
      <div className="mic-menu">
        <div className="mic-menu__stage">
          <Suspense fallback={<div className="mic-loading">Cargando microscopio</div>}>
            <Microscope3D cover mag={40} stage={0.5} light={0.85} slideTint="#c97b92" slideKey="menu" />
          </Suspense>
        </div>
        <div className="mic-menu__copy">
          <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} onClick={onExit} className="mic-menu__back">
            Volver
          </Button>
          <div className="stack" style={{ ["--gap" as string]: "8px" }}>
            <span className="eyebrow">Laboratorio virtual</span>
            <h1>Microscopio</h1>
            <p className="muted">Gradúa el microscopio como en el laboratorio y reconoce lo que ves. {SPECIMENS.length} muestras de {AREAS.length} áreas, cada partida con campos distintos.</p>
          </div>

          <section className="mic-setup" aria-label="Configura tu práctica">
            <div className="mic-setup__row">
              <span className="mic-setup__label">Tu carrera</span>
              <div className="mic-chips">
                <button className="chip" aria-pressed={setup.career === null} onClick={() => setSetup({ career: null, area: null })}>
                  <Shuffle size={14} /> Al azar
                </button>
                {CAREERS_WITH_SAMPLES.map((c) => (
                  <button key={c.id} className="chip" aria-pressed={setup.career === c.id} onClick={() => setSetup({ career: c.id, area: null })}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mic-setup__row">
              <span className="mic-setup__label">Área</span>
              <div className="mic-chips">
                <button className="chip" aria-pressed={setup.area === null} onClick={() => setSetup({ area: null })}>
                  Todas <span className="chip__n">{careerPool.length}</span>
                </button>
                {areas.map((a) => (
                  <button key={a.id} className="chip" aria-pressed={setup.area === a.id} onClick={() => setSetup({ area: a.id })}>
                    {a.label} <span className="chip__n">{a.n}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="mic-setup__row">
              <span className="mic-setup__label">Nivel</span>
              <Segmented<Level>
                label="Nivel"
                value={setup.level}
                onChange={(level) => setSetup({ level })}
                options={[
                  { value: 0, label: "Todos" },
                  { value: 1, label: "Básico" },
                  { value: 2, label: "Intermedio" },
                  { value: 3, label: "Avanzado" }
                ]}
              />
            </div>
          </section>

          <div className="mic-modes">
            <button className="mic-mode is-primary" onClick={() => start("challenge")} disabled={!pool.length}>
              <Target size={22} />
              <span>
                <strong>Desafío</strong>
                <small>{Math.min(ROUNDS, pool.length)} muestras al azar de {pool.length}</small>
              </span>
              <CostTag cost={PRICES.soloSession} />
            </button>
            <button className="mic-mode" onClick={() => start("cases")} disabled={!cases.length}>
              <Stethoscope size={22} />
              <span>
                <strong>Casos clínicos</strong>
                <small>{cases.length ? `Diagnostica con varias láminas · ${cases.length} ${cases.length === 1 ? "caso" : "casos"}` : "Sin casos para esta selección"}</small>
              </span>
              <CostTag cost={PRICES.soloSession} />
            </button>
            <button className="mic-mode" onClick={openAtlas} disabled={!pool.length}>
              <BookOpen size={22} />
              <span>
                <strong>Atlas</strong>
                <small>Explora sin tiempo · {pool.length} muestras</small>
              </span>
              <CostTag cost={0} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------- resumen */
  if (mode === "summary") {
    const correct = results.filter((r) => r.correct).length;
    return (
      <div className="container mic-summary">
        <div className="panel panel--pad stack" style={{ ["--gap" as string]: "18px" }}>
          <div className="row">
            <Trophy size={28} color="var(--warning)" />
            <div>
              <h2>{score} puntos</h2>
              <p className="muted">
                {correct} de {total} {kind === "cases" ? "casos resueltos" : "muestras reconocidas"}
              </p>
            </div>
          </div>
          <div className="mic-review">
            {results.map((r, i) => (
              <div key={i} className={`mic-review__item ${r.correct ? "is-ok" : "is-bad"}`}>
                {r.correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                <div>
                  <strong>{r.title}</strong>
                  <p className="subtle">{r.detail}</p>
                </div>
                <span className="mic-review__pts">{r.points}</span>
              </div>
            ))}
          </div>
          <div className="row">
            <Button variant="primary" icon={<RotateCcw size={18} />} onClick={() => start(kind)}>Jugar otra vez · {PRICES.soloSession} crédito</Button>
            <Button icon={<BookOpen size={18} />} onClick={openAtlas}>Repasar en el atlas</Button>
            <Button variant="ghost" onClick={() => setMode("menu")}>Cambiar modo</Button>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------ juego */
  const activeInfo = part && part !== "ocular" ? PARTS.find((p) => p.id === part)! : null;
  const band = OBJECTIVES.find((o) => o.mag === mag)!.band;
  const isCase = mode === "play" && round?.kind === "case";
  const slides = mode === "play" && round ? round.slides : [];
  const atlasGroups = AREAS.map((a) => ({ ...a, items: pool.filter((s) => s.area === a.id) })).filter((g) => g.items.length);

  return (
    <div className="mic">
      <div className="mic__canvas">
        <Suspense fallback={<div className="mic-loading">Cargando microscopio</div>}>
          <Microscope3D
            mag={mag}
            stage={stage}
            light={light}
            slideTint={sp?.slideTint ?? null}
            slideKey={`${mode}-${specimenId}-${fieldSeed}`}
            activePart={part}
            showHotspots={!part}
            onPart={selectPart}
            onTurn={turn}
          />
        </Suspense>
      </div>

      <header className="mic__top">
        <button className="mic__iconbtn" onClick={() => setMode("menu")} aria-label="Menú">
          <ArrowLeft size={20} />
        </button>
        <div className="mic__title">
          <strong>{mode === "atlas" ? "Atlas" : isCase ? `Caso ${idx + 1}/${total}` : `Muestra ${idx + 1}/${total}`}</strong>
          {mode === "play" && <span className="subtle">{score} pts{streak > 1 ? ` · racha x${streak}` : ""}</span>}
        </div>
        {isCase && (
          <button className="mic__iconbtn" onClick={() => setStoryOpen(true)} aria-label="Ver historia clínica">
            <FileText size={18} />
          </button>
        )}
        <span className="mic__mag" style={{ ["--band" as string]: band }}>{mag}x</span>
      </header>

      {coach && !part && !isCase && (
        <div className="mic__coach">
          <Hand size={16} />
          <span>Toca las piezas marcadas para graduarlas. Arrastra el fondo para girar el microscopio.</span>
          <button onClick={() => setCoach(false)} aria-label="Cerrar ayuda"><X size={14} /></button>
        </div>
      )}

      <div className="mic__dock">
        {activeInfo && (
          <div className="mic__hud panel">
            <div className="mic__hudhead">
              <div>
                <strong>{activeInfo.label}</strong>
                <p className="subtle">{activeInfo.hint}</p>
              </div>
              <button className="mic__iconbtn" onClick={() => setPart(null)} aria-label="Volver a la vista completa">
                <X size={18} />
              </button>
            </div>
            <PartControl part={activeInfo.id} mag={mag} setMag={setMag} light={light} turn={turn} />
          </div>
        )}

        {slides.length > 1 && (
          <div className="mic__slides" role="tablist" aria-label="Láminas del caso">
            {slides.map((s, i) => (
              <button key={i} role="tab" aria-selected={slide === i} onClick={() => changeSlide(i)}>
                <Layers size={14} />
                <span>Lámina {i + 1}</span>
                <small>{s.label}</small>
              </button>
            ))}
          </div>
        )}

        <nav className="mic__parts" aria-label="Piezas del microscopio">
          {PARTS.filter((p) => p.id !== "ocular").map((p) => (
            <button key={p.id} className="mic__chip" aria-pressed={part === p.id} onClick={() => selectPart(part === p.id ? null : p.id)}>
              {p.short}
              {p.id === "revolver" && <span className="subtle">{mag}x</span>}
              {p.id === "luz" && <span className="subtle">{Math.round(light * 100)}%</span>}
            </button>
          ))}
        </nav>

        <div className="mic__actions">
          <Button size="lg" icon={<Eye size={20} />} onClick={() => selectPart("ocular")}>
            Mirar por el ocular
          </Button>
          {mode === "play" ? (
            <Button size="lg" variant="primary" icon={<ListChecks size={20} />} onClick={() => setAnswerOpen(true)}>
              {chosen === null ? (isCase ? "Dar diagnóstico" : "Estoy listo para responder") : "Ver resultado"}
            </Button>
          ) : (
            <Button size="lg" variant="primary" icon={<BookOpen size={20} />} onClick={() => setAnswerOpen(true)}>
              Ficha de la muestra
            </Button>
          )}
        </div>
      </div>

      {lensOpen && (
        <div className="lens" role="dialog" aria-modal aria-label="Vista por el ocular">
          <div className="lens__top">
            <span className="mic__mag" style={{ ["--band" as string]: band }}>{mag}x{mag === 100 ? " · aceite" : ""}</span>
            <div className={`lens__focus ${inFocus ? "is-ok" : ""}`} role="meter" aria-label="Nitidez" aria-valuenow={sharpness} aria-valuemin={0} aria-valuemax={100}>
              <span>{inFocus ? "Imagen nítida" : sharpness > 55 ? "Casi: usa el micrométrico" : "Desenfocado"}</span>
              <span className="lens__meter"><span style={{ width: `${Math.max(3, sharpness)}%` }} /></span>
            </div>
            <button className="mic__iconbtn" onClick={() => { setLensOpen(false); setPart(null); }} aria-label="Cerrar ocular">
              <X size={20} />
            </button>
          </div>
          {slides.length > 1 && (
            <div className="lens__slides">
              {slides.map((s, i) => (
                <button key={i} aria-pressed={slide === i} onClick={() => changeSlide(i)}>
                  Lámina {i + 1}: {s.label}
                </button>
              ))}
            </div>
          )}
          <div className="lens__view">
            <OcularView specimenId={specimenId} seed={fieldSeed} mag={mag} blur={blur} light={light} />
          </div>
          <LensControls mag={mag} setMag={setMag} light={light} turn={turn} />
          {mode === "play" && (
            <Button variant="primary" size="lg" block icon={<ListChecks size={20} />} onClick={() => { setLensOpen(false); setPart(null); setAnswerOpen(true); }}>
              {isCase ? "Dar diagnóstico" : "Estoy listo para responder"}
            </Button>
          )}
        </div>
      )}

      {isCase && round?.case && (
        <Sheet open={storyOpen} onClose={() => setStoryOpen(false)} title={<span className="eyebrow">Historia clínica · Caso {idx + 1} de {total}</span>}>
          <div className="stack">
            <h3>{round.case.title}</h3>
            <p>{round.case.story}</p>
            <div className="mic-caseslides">
              {round.slides.map((s, i) => (
                <span key={i} className="badge"><ClipboardList size={13} /> Lámina {i + 1}: {s.label}</span>
              ))}
            </div>
            <p className="muted">Revisa {round.slides.length > 1 ? "cada lámina" : "la lámina"} en el microscopio y luego da tu diagnóstico.</p>
            <Button variant="primary" size="lg" icon={<Eye size={18} />} onClick={() => { setStoryOpen(false); selectPart("ocular"); }}>
              Ir al microscopio
            </Button>
          </div>
        </Sheet>
      )}

      <Sheet
        open={answerOpen}
        onClose={() => setAnswerOpen(false)}
        title={<span className="eyebrow">{mode === "atlas" ? "Atlas" : isCase ? `Caso ${idx + 1} de ${total}` : `Muestra ${idx + 1} de ${total}`}</span>}
      >
        {mode === "play" && round && sp && (
          <div className="stack">
            {isCase && round.case ? (
              <>
                <p className="muted">{round.case.story}</p>
                <h3>{round.case.question}</h3>
              </>
            ) : (
              <>
                <div className="row" style={{ ["--gap" as string]: "6px" }}>
                  <span className="badge">{areaLabel(sp.area)}</span>
                  <span className="badge">{sp.stain}</span>
                </div>
                <h3>¿Qué observaste en el ocular?</h3>
              </>
            )}
            <OptionList options={round.options} chosen={chosen} correct={chosen !== null ? round.answer : null} onChoose={choose} />
            {chosen !== null ? (
              <>
                <div className={`feedback ${chosen === round.answer ? "is-ok" : "is-bad"}`}>
                  {chosen === round.answer ? <CheckCircle2 color="var(--success)" /> : <XCircle color="var(--danger)" />}
                  {isCase && round.case ? (
                    <p><strong>{round.case.options[round.case.answer]}.</strong> {round.case.explanation}</p>
                  ) : (
                    <p><strong>{sp.name}.</strong> {sp.explanation}</p>
                  )}
                </div>
                <Button variant="primary" size="lg" onClick={next} icon={<ChevronRight size={18} />}>
                  {idx + 1 >= total ? "Ver resultados" : isCase ? "Siguiente caso" : "Siguiente muestra"}
                </Button>
              </>
            ) : (
              <Button variant="ghost" icon={<Eye size={18} />} onClick={() => { setAnswerOpen(false); selectPart("ocular"); }}>Volver a mirar</Button>
            )}
          </div>
        )}
        {mode === "atlas" && sp && (
          <div className="stack">
            <label className="field">
              <span>Muestra</span>
              <select className="input" value={atlasId} onChange={(e) => { setAtlasId(e.target.value); setAtlasSeed(randomSeed()); }}>
                {atlasGroups.map((g) => (
                  <optgroup key={g.id} label={g.label}>
                    {g.items.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <h3>{sp.name}</h3>
            <p className="muted">{sp.explanation}</p>
            <p><strong>Cómo reconocerla:</strong> <span className="muted">{sp.hint}</span></p>
            <div className="row" style={{ ["--gap" as string]: "6px" }}>
              <span className="badge">{areaLabel(sp.area)}</span>
              <span className="badge">{sp.stain}</span>
              <span className="badge">Recomendado: {sp.minMag}x</span>
            </div>
            <div className="row">
              <Button icon={<Eye size={18} />} onClick={() => { setAnswerOpen(false); selectPart("ocular"); }}>Mirar esta muestra</Button>
              <Button variant="ghost" icon={<Shuffle size={18} />} onClick={() => setAtlasSeed(randomSeed())}>Otro campo</Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function MagButtons({ mag, setMag }: { mag: Magnification; setMag: (m: Magnification) => void }) {
  return (
    <div className="mags" role="group" aria-label="Objetivo">
      {OBJECTIVES.map((o) => (
        <button key={o.mag} aria-pressed={o.mag === mag} onClick={() => { setMag(o.mag); sfx.click(); }} style={{ ["--band" as string]: o.band }}>
          <i />
          {o.mag}x
        </button>
      ))}
    </div>
  );
}

function PartControl({ part, mag, setMag, light, turn }: { part: PartId; mag: Magnification; setMag: (m: Magnification) => void; light: number; turn: (p: PartId, t: number) => void }) {
  if (part === "revolver") return <MagButtons mag={mag} setMag={setMag} />;
  if (part === "luz")
    return (
      <div className="stack" style={{ ["--gap" as string]: "10px" }}>
        <div className="gauge"><span style={{ width: `${light * 100}%` }} /></div>
        <Dial ariaLabel="Intensidad de luz" leftLabel="Menos luz" rightLabel="Más luz" onTurn={(t) => turn("luz", t)} />
      </div>
    );
  return (
    <Dial
      ariaLabel={part === "macro" ? "Tornillo macrométrico" : "Tornillo micrométrico"}
      leftLabel="Bajar platina"
      rightLabel="Subir platina"
      step={part === "macro" ? 0.05 : 0.15}
      onTurn={(t) => turn(part, t)}
    />
  );
}

function LensControls({ mag, setMag, light, turn }: { mag: Magnification; setMag: (m: Magnification) => void; light: number; turn: (p: PartId, t: number) => void }) {
  const [tab, setTab] = useState<"macro" | "micro" | "luz">("macro");
  return (
    <div className="lens__controls">
      <MagButtons mag={mag} setMag={setMag} />
      <div className="lens__tabs" role="tablist">
        {(["macro", "micro", "luz"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === "macro" ? "Macrométrico" : t === "micro" ? "Micrométrico" : `Luz ${Math.round(light * 100)}%`}
          </button>
        ))}
      </div>
      <PartControl part={tab} mag={mag} setMag={setMag} light={light} turn={turn} />
    </div>
  );
}
