import { Suspense, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, CalendarCheck, CheckCircle2, ChevronRight, Flame, Layers, RotateCcw, Shuffle, Swords, Trophy, X, XCircle, Zap } from "lucide-react";
import type { GameProps } from "@/core/games/types";
import type { CareerId } from "@/core/content/schema";
import { CAREERS } from "@/core/content/careers";
import { useProfile } from "@/core/identity/profile";
import { useRoomIdentity } from "@/core/identity/roomIdentity";
import { createRoom } from "@/core/rooms/api";
import { chargeCredits, useWallet } from "@/core/billing/wallet";
import { PRICES } from "@/core/billing/pricing";
import { NameDialog } from "@/features/rooms/NameDialog";
import { Rng, randomSeed } from "@/core/rng";
import { sfx } from "@/core/audio/sfx";
import { Button } from "@/ui/Button";
import { Segmented } from "@/ui/Segmented";
import { Sheet } from "@/ui/Sheet";
import { CostTag } from "@/ui/CostTag";
import { BONES, CAREER_REGIONS, REGIONS, SKULL_PARTS, getBone, regionLabel, type Level, type RegionId, type V3, type View } from "./bones";
import { buildPractice, buildReview, cardPool, landmarkOf, skullPartOf, type Card, type DeckFilter } from "./deck";
import { gradeFor, isDue, isMastered, review, type CardState } from "./srs";
import type { Marker } from "./BoneViewer";
import { BoneViewer, Coach, Dock, RoundCard, RoundStage, Stage, judgeAnswer, makeRound, type Round } from "./play";
import { DUEL_TURNS } from "./duel";
import { ASSEMBLIES, getAssembly } from "./assemblies";
import { DAYS_KEY, SETUP_KEY, SRS_KEY, loadJson, saveJson } from "./storage";
import DuelRoom from "./DuelRoom";
import "../microscope/microscope.css";
import "./osteo.css";

/* ------------------------------------------------------------ persistencia */

const PRACTICE_N = 12;
const today = () => new Date().toISOString().slice(0, 10);

/** Días seguidos estudiando (hoy o ayer cuenta para no romper la racha) */
function streakOf(days: string[]) {
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  if (!set.has(today())) d.setDate(d.getDate() - 1);
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

const MENU_MODEL: Record<RegionId, string> = { craneo: "craneo", columna: "l3", torax: "esternon", superior: "scapula", pelvis: "hip", inferior: "femur" };

const CAREERS_WITH_BONES = CAREERS.filter((c) => CAREER_REGIONS[c.id]);

type Mode = "menu" | "play" | "explore" | "summary";
type PlayKind = "review" | "practice";

interface Result {
  card: Card;
  correct: boolean;
  points: number;
}

const clampLevel = (l: number) => l as 0 | Level;

/* ================================================================ juego */

export default function OsteoGame(props: GameProps) {
  if (props.room) return <DuelRoom room={props.room} onExit={props.onExit} />;
  return <OsteoSolo onExit={props.onExit} />;
}

function OsteoSolo({ onExit }: { onExit: () => void }) {
  const nav = useNavigate();
  const identity = useRoomIdentity();
  const balance = useWallet((s) => s.balance);
  const freeLeft = useWallet((s) => s.freeRoomsLeft());
  const [askName, setAskName] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const profileCareer = useProfile((s) => s.career);
  const [setup, setSetupState] = useState<DeckFilter>(() => {
    const saved = loadJson<DeckFilter | null>(SETUP_KEY, null);
    if (saved) return saved;
    const career = profileCareer && CAREER_REGIONS[profileCareer] ? profileCareer : null;
    return { career, region: null, level: 0 };
  });
  const setSetup = (patch: Partial<DeckFilter>) =>
    setSetupState((s) => {
      const next = { ...s, ...patch };
      saveJson(SETUP_KEY, next);
      return next;
    });
  const [states, setStates] = useState<Record<string, CardState>>(() => loadJson(SRS_KEY, {}));
  const [days, setDays] = useState<string[]>(() => loadJson(DAYS_KEY, []));

  const pool = useMemo(() => cardPool(setup), [setup]);
  const now = Date.now();
  const dueCount = pool.filter((c) => isDue(states[c.id], now)).length;
  const newCount = pool.filter((c) => !states[c.id]).length;
  const mastered = pool.filter((c) => isMastered(states[c.id])).length;
  const streak = streakOf(days);

  const [mode, setMode] = useState<Mode>("menu");
  const [kind, setKind] = useState<PlayKind>("review");
  const [queue, setQueue] = useState<Round[]>([]);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [tap, setTap] = useState<{ pos: V3; mesh: string } | null>(null);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const [startedAt, setStartedAt] = useState(Date.now());
  const [coach, setCoach] = useState(true);

  const round = queue[idx];
  const card = round?.card;
  const bone = card ? getBone(card.boneId)! : null;

  const start = async (k: PlayKind) => {
    const rng = new Rng(randomSeed());
    const cards: Card[] = k === "review" ? buildReview(pool, states, Date.now(), rng) : buildPractice(pool, states, PRACTICE_N, rng);
    if (!cards.length) return;
    // cada sesión de repaso o práctica cuesta créditos (se cobra al empezar, no al terminar)
    if (!(await chargeCredits(PRICES.soloSession, `Osteo Cards · ${k === "review" ? "Repaso" : "Práctica rápida"}`))) {
      nav("/creditos");
      return;
    }
    setKind(k);
    setQueue(cards.map((c) => makeRound(c, rng)));
    setIdx(0);
    setResults([]);
    resetCard();
    setMode("play");
  };

  const resetCard = () => {
    setChosen(null);
    setTap(null);
    setAnswered(null);
    setStartedAt(Date.now());
  };

  const finishCard = (correct: boolean) => {
    if (!round || answered !== null) return;
    const ms = Date.now() - startedAt;
    setAnswered(correct);
    (correct ? sfx.ok : sfx.bad)();
    const firstTry = !results.some((r) => r.card.id === round.card.id) || kind !== "review";
    const points = correct ? 100 + Math.max(0, Math.round(50 - ms / 400)) : 0;
    if (firstTry) setResults((r) => [...r, { card: round.card, correct, points: kind === "review" && queue.slice(0, idx).some((q) => q.card.id === round.card.id) ? 0 : points}]);
    if (firstTry) {
      setStates((s) => {
        const next = { ...s, [round.card.id]: review(s[round.card.id], gradeFor(correct, ms), Date.now()) };
        saveJson(SRS_KEY, next);
        return next;
      });
    }
    // en el repaso, lo fallado vuelve unas tarjetas más adelante (paso de reaprendizaje)
    if (!correct && kind === "review") {
      setQueue((q) => {
        const copy = [...q];
        copy.splice(Math.min(copy.length, idx + 4), 0, { ...round, seed: round.seed + 1 });
        return copy;
      });
    }
  };

  const next = () => {
    if (idx + 1 >= queue.length) {
      const d = today();
      if (!days.includes(d)) {
        const nd = [...days, d].slice(-400);
        setDays(nd);
        saveJson(DAYS_KEY, nd);
      }
      sfx.win();
      setMode("summary");
      return;
    }
    setIdx(idx + 1);
    resetCard();
  };

  const onChoose = (i: number) => {
    if (answered !== null) return;
    setChosen(i);
    finishCard(judgeAnswer(round, { choice: i }));
  };

  const onTap = (pos: V3, mesh: string) => {
    if (!card || answered !== null) return;
    setTap({ pos, mesh });
    finishCard(judgeAnswer(round, { tap: { pos, mesh } }));
  };

  const canAfford = freeLeft > 0 || balance >= PRICES.groupRoom;
  const startDuel = async (name = identity.name) => {
    setRoomBusy(true);
    setRoomError(null);
    const res = await createRoom({ gameId: "osteo-cards", gameTitle: "Osteo Cards · Duelo", maxPlayers: 2, host: { id: identity.id, name } });
    setRoomBusy(false);
    if (res.ok) nav(`/sala/${res.code}`);
    else setRoomError(res.message);
  };

  // preparar el modelo de la siguiente tarjeta
  useEffect(() => {
    const nb = queue[idx + 1] && getBone(queue[idx + 1].card.boneId);
    if (nb) import("./BoneViewer").then((m) => m.preloadBone(nb.file));
  }, [queue, idx]);

  /* ------------------------------------------------------------ menú */
  if (mode === "menu") {
    const careerPool = cardPool({ ...setup, region: null, level: 0 });
    const regions = REGIONS.map((r) => ({ ...r, n: careerPool.filter((c) => c.region === r.id).length })).filter((r) => r.n > 0);
    const reviewN = Math.min(20, dueCount) + Math.min(8, Math.max(0, 20 - dueCount), newCount);
    return (
      <div className="osteo-menu">
        <div className="osteo-menu__stage">
          <Suspense fallback={<div className="osteo-loading">Cargando huesos</div>}>
            <BoneViewer file={MENU_MODEL[setup.region ?? "craneo"]} view="ant" autoRotate distance={1.3} interactive={false} />
          </Suspense>
        </div>
        <div className="osteo-menu__copy">
          <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} onClick={onExit} className="osteo-menu__back">
            Volver
          </Button>
          <div className="stack" style={{ ["--gap" as string]: "8px" }}>
            <span className="eyebrow" style={{ color: "#f59e0b" }}>Anatomía 3D</span>
            <h1>Osteo Cards</h1>
            <p className="muted">Huesos reales escaneados que puedes girar. Toca el accidente que se pide y repasa justo antes de olvidarlo.</p>
          </div>

          <div className="osteo-stats">
            <div>
              <CalendarCheck size={18} />
              <strong>{dueCount}</strong>
              <span>para hoy</span>
            </div>
            <div>
              <Layers size={18} />
              <strong>
                {mastered}
                <small>/{pool.length}</small>
              </strong>
              <span>dominadas</span>
            </div>
            <div>
              <Flame size={18} />
              <strong>{streak}</strong>
              <span>{streak === 1 ? "día seguido" : "días seguidos"}</span>
            </div>
          </div>

          <section className="mic-setup" aria-label="Configura tu práctica">
            <div className="mic-setup__row">
              <span className="mic-setup__label">Tu carrera</span>
              <div className="mic-chips">
                <button className="chip" aria-pressed={setup.career === null} onClick={() => setSetup({ career: null, region: null })}>
                  <Shuffle size={14} /> Todo el esqueleto
                </button>
                {CAREERS_WITH_BONES.map((c) => (
                  <button key={c.id} className="chip" aria-pressed={setup.career === c.id} onClick={() => setSetup({ career: c.id as CareerId, region: null })}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mic-setup__row">
              <span className="mic-setup__label">Región</span>
              <div className="mic-chips">
                <button className="chip" aria-pressed={setup.region === null} onClick={() => setSetup({ region: null })}>
                  Todas <span className="chip__n">{careerPool.length}</span>
                </button>
                {regions.map((r) => (
                  <button key={r.id} className="chip" aria-pressed={setup.region === r.id} onClick={() => setSetup({ region: r.id })}>
                    {r.label} <span className="chip__n">{r.n}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="mic-setup__row">
              <span className="mic-setup__label">Nivel</span>
              <Segmented<number>
                label="Nivel"
                value={setup.level}
                onChange={(l) => setSetup({ level: clampLevel(l) })}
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
            <button className="mic-mode is-primary osteo-mode" onClick={() => start("review")} disabled={!reviewN}>
              <CalendarCheck size={22} />
              <span>
                <strong>Repaso de hoy</strong>
                <small>{reviewN ? `${Math.min(dueCount, 20)} pendientes · ${Math.min(8, Math.max(0, 20 - dueCount), newCount)} nuevas` : "Todo al día. Vuelve mañana o practica."}</small>
              </span>
              <CostTag cost={PRICES.soloSession} />
            </button>
            <button className="mic-mode osteo-mode" onClick={() => start("practice")} disabled={!pool.length}>
              <Zap size={22} />
              <span>
                <strong>Práctica rápida</strong>
                <small>{Math.min(PRACTICE_N, pool.length)} tarjetas al azar, más peso a lo que fallas</small>
              </span>
              <CostTag cost={PRICES.soloSession} />
            </button>
            <button
              className="mic-mode osteo-mode"
              onClick={() => (!canAfford ? nav("/creditos") : identity.name ? startDuel() : setAskName(true))}
              disabled={pool.length < 4 || roomBusy}
            >
              <Swords size={22} />
              <span>
                <strong>Duelo en línea</strong>
                <small>Comparte el link de la sala · {DUEL_TURNS} turnos con tiempo · tu rival entra gratis</small>
              </span>
              <CostTag cost={freeLeft > 0 ? 0 : PRICES.groupRoom} label="Gratis esta semana" />
            </button>
            {roomError && <p className="error">{roomError}</p>}
            <button className="mic-mode osteo-mode" onClick={() => setMode("explore")}>
              <BookOpen size={22} />
              <span>
                <strong>Explorar</strong>
                <small>Gira cada hueso y toca sus accidentes para estudiarlos</small>
              </span>
              <CostTag cost={0} />
            </button>
          </div>
          {askName && (
            <NameDialog
              title="¿Con qué nombre te verá tu rival?"
              onCancel={() => setAskName(false)}
              onDone={(name) => {
                identity.setName(name);
                setAskName(false);
                void startDuel(name);
              }}
            />
          )}
          <p className="osteo-credit subtle">Modelos: BodyParts3D, © 2008 Life Science Integrated Database Center, CC BY-SA 2.1 JP.</p>
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------- explorar */
  if (mode === "explore") return <Explore pool={pool} onBack={() => setMode("menu")} />;

  /* ---------------------------------------------------------- resumen */
  if (mode === "summary") {
    const correct = results.filter((r) => r.correct).length;
    const score = results.reduce((a, r) => a + r.points, 0);
    const nextDue = Object.values(states).filter((s) => s.due > Date.now()).sort((a, b) => a.due - b.due)[0];
    return (
      <div className="container osteo-summary">
        <div className="panel panel--pad stack" style={{ ["--gap" as string]: "18px" }}>
          {(
            <div className="row">
              <Trophy size={28} color="var(--warning)" />
              <div>
                <h2>
                  {correct} de {results.length} al primer intento
                </h2>
                <p className="muted">
                  {score} puntos
                  {nextDue ? ` · próximo repaso ${new Date(nextDue.due).toLocaleDateString("es-PE", { weekday: "long", day: "numeric" })}` : ""}
                </p>
              </div>
            </div>
          )}
          <div className="mic-review">
            {results.map((r, i) => {
              const b = getBone(r.card.boneId)!;
              const what = r.card.kind === "tap" || r.card.kind === "name" ? landmarkOf(r.card)?.name : r.card.kind === "skull" || r.card.kind === "skulltap" ? skullPartOf(r.card)?.name : b.name;
              return (
                <div key={i} className={`mic-review__item ${r.correct ? "is-ok" : "is-bad"}`}>
                  {r.correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                  <div>
                    <strong>{what}</strong>
                    <p className="subtle">{b.name}</p>
                  </div>
                  <span className="mic-review__pts">{r.points}</span>
                </div>
              );
            })}
          </div>
          <div className="row">
            <Button variant="primary" icon={<RotateCcw size={18} />} onClick={() => start(kind)}>
              {kind === "review" ? "Seguir repasando" : "Jugar otra vez"} · {PRICES.soloSession} crédito
            </Button>
            <Button icon={<BookOpen size={18} />} onClick={() => setMode("explore")}>
              Explorar huesos
            </Button>
            <Button variant="ghost" onClick={() => setMode("menu")}>
              Menú
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------ juego */
  if (!round || !card || !bone) return null;
  const total = queue.length;
  const pct = Math.round((idx / total) * 100);

  return (
    <div className="osteo">
      <RoundStage round={round} answered={answered} tap={tap} viewKey={`${idx}-${answered}`} onTap={onTap} />

      <header className="mic__top">
        <button className="mic__iconbtn" onClick={() => setMode("menu")} aria-label="Salir al menú">
          <X size={20} />
        </button>
        <div className="osteo__progress" aria-label={`Tarjeta ${idx + 1} de ${total}`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <span className="osteo__count">
          {idx + 1}/{total}
        </span>
      </header>

      {coach && (card.kind === "tap" || card.kind === "skulltap") && answered === null && <Coach onClose={() => setCoach(false)} />}

      <Dock>
        <RoundCard
          round={round}
          answered={answered}
          chosen={chosen}
          onChoose={onChoose}
          extra={!answered && kind === "review" ? <p className="subtle">Esta tarjeta volverá en unos minutos.</p> : null}
          action={
            <Button variant="primary" onClick={next} icon={<ChevronRight size={18} />}>
              {idx + 1 >= queue.length ? "Ver resultado" : "Siguiente"}
            </Button>
          }
        />
      </Dock>
    </div>
  );
}

/* ========================================================== explorar */

function Explore({ pool, onBack }: { pool: Card[]; onBack: () => void }) {
  const ids = [...new Set(pool.map((c) => c.boneId))];
  const bones = BONES.filter((b) => ids.includes(b.id));
  const regionsInPool = new Set(bones.map((b) => b.region));
  const assemblies = ASSEMBLIES.filter((a) => regionsInPool.has(a.region));
  const [boneId, setBoneId] = useState(bones[0]?.id ?? "femur");
  const [asmId, setAsmId] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [mesh, setMesh] = useState<string | null>(null);
  const [labels, setLabels] = useState(true);
  const [mirror, setMirror] = useState(false);
  const [vk, setVk] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const [viewOv, setViewOv] = useState<View | null>(null);
  const asm = asmId ? getAssembly(asmId) : undefined;
  const bone = getBone(boneId)!;
  const lm = asm ? undefined : bone.landmarks.find((l) => l.id === sel);
  const skullPart = asm ? undefined : SKULL_PARTS.find((p) => p.mesh === mesh);
  const asmPart = asm && mesh ? asm.parts[mesh] : undefined;
  const byRegion = REGIONS.map((r) => ({ ...r, asm: assemblies.filter((a) => a.region === r.id), items: bones.filter((b) => b.region === r.id) })).filter((g) => g.items.length || g.asm.length);

  const markers: Marker[] = asm
    ? []
    : bone.landmarks
        .filter((l) => l.pos)
        .map((l, i) => ({ id: l.id, pos: l.pos!, tone: l.id === sel ? "target" : "info", label: labels || l.id === sel ? (l.id === sel ? l.name : String(i + 1)) : undefined }));

  const choose = (next: { bone?: string; asm?: string }) => {
    if (next.bone) setBoneId(next.bone);
    setAsmId(next.asm ?? null);
    setSel(null);
    setMesh(null);
    setMirror(false);
    setViewOv(null);
    setListOpen(false);
  };

  const studyBone = asmPart?.bone && bones.some((b) => b.id === asmPart.bone) ? asmPart.bone : null;
  const title = asm ? asm.name : bone.name;
  const subtitle = asm ? `${regionLabel(asm.region)} · ${Object.keys(asm.parts).length} huesos` : `${regionLabel(bone.region)} · ${bone.landmarks.length} accidentes`;

  return (
    <div className="osteo">
      <Stage>
        <BoneViewer
          key={asm?.file ?? bone.file}
          file={asm?.file ?? bone.file}
          mirror={!asm && mirror}
          view={lm?.view ?? viewOv ?? asm?.view ?? bone.view}
          viewKey={`${asmId ?? boneId}-${sel}-${vk}`}
          distance={asm?.distance}
          markers={markers}
          highlight={asm ? (mesh ? [mesh] : undefined) : mesh ? SKULL_PARTS.filter((p) => p.name === skullPart?.name).map((p) => p.mesh) : undefined}
          onMarker={(id) => {
            setSel(id);
            setMesh(null);
          }}
          onTap={
            asm || bone.id === "craneo"
              ? (_p, m) => {
                  setMesh(m);
                  setSel(null);
                }
              : undefined
          }
        />
      </Stage>

      <header className="mic__top">
        <button className="mic__iconbtn" onClick={onBack} aria-label="Volver al menú">
          <ArrowLeft size={20} />
        </button>
        <div className="mic__title">
          <strong>{title}</strong>
          <span className="subtle">{subtitle}</span>
        </div>
        <button className="mic__chip" onClick={() => setListOpen(true)}>
          Huesos
        </button>
      </header>

      <Dock>
        <div className="panel osteo__card">
          {lm || skullPart || asmPart ? (
            <>
              <div className="osteo__cardhead">
                <span className="osteo__tag">{lm ? "Accidente" : "Hueso"}</span>
                <button
                  className="osteo__close"
                  onClick={() => {
                    setSel(null);
                    setMesh(null);
                  }}
                  aria-label="Cerrar"
                >
                  <X size={16} />
                </button>
              </div>
              <h3 className="osteo__prompt">{lm?.name ?? skullPart?.name ?? asmPart?.name}</h3>
              <p className="osteo__info">{lm?.info ?? skullPart?.info ?? asmPart?.info}</p>
              {studyBone && (
                <Button size="sm" icon={<ChevronRight size={16} />} onClick={() => choose({ bone: studyBone })}>
                  Ver sus accidentes
                </Button>
              )}
            </>
          ) : (
            <>
              <h3 className="osteo__prompt">{title}</h3>
              <p className="osteo__info">
                {asm ? `${asm.info} Toca un hueso para ver su nombre.` : `${bone.info} ${bone.id === "craneo" ? "Toca un hueso para ver su nombre, o un número para ver el accidente." : "Toca un número para ver el accidente."}`}
              </p>
            </>
          )}
          <div className="mic__parts">
            {!asm && (
              <button className="mic__chip" aria-pressed={labels} onClick={() => setLabels((v) => !v)}>
                Números
              </button>
            )}
            {!asm && bone.paired && (
              <button className="mic__chip" aria-pressed={mirror} onClick={() => setMirror((v) => !v)}>
                {mirror ? "Izquierdo" : "Derecho"}
              </button>
            )}
            {(["ant", "post", "lat", "med", "sup", "inf"] as View[]).map((v) => (
              <button
                key={v}
                className="mic__chip"
                onClick={() => {
                  setSel(null);
                  setVk((k) => k + 1);
                  setViewOv(v);
                }}
              >
                {VIEW_LABEL[v]}
              </button>
            ))}
          </div>
        </div>
      </Dock>

      <Sheet open={listOpen} onClose={() => setListOpen(false)} title="Elige un hueso o una región">
        <div className="stack" style={{ ["--gap" as string]: "14px" }}>
          {byRegion.map((g) => (
            <div key={g.id} className="stack" style={{ ["--gap" as string]: "6px" }}>
              <span className="mic-setup__label">{g.label}</span>
              <div className="osteo-bonelist">
                {g.asm.map((a) => (
                  <button key={a.id} className="chip osteo-chip--asm" aria-pressed={asmId === a.id} onClick={() => choose({ asm: a.id })}>
                    <Layers size={14} /> {a.name}
                  </button>
                ))}
                {g.items.map((b) => (
                  <button key={b.id} className="chip" aria-pressed={!asmId && b.id === boneId} onClick={() => choose({ bone: b.id })}>
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

const VIEW_LABEL: Record<View, string> = { ant: "Anterior", post: "Posterior", lat: "Lateral", med: "Medial", sup: "Superior", inf: "Inferior" };
