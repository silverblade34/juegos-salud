import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowLeft, Hand, Search, CheckCircle2, ChevronRight, Clock, FlaskConical, HeartPulse, RotateCcw, Star, Stethoscope, Syringe, Trophy, Users, Volume2, VolumeX, Wifi, XCircle } from "lucide-react";
import type { GameProps } from "@/core/games/types";
import type { CareerId } from "@/core/content/schema";
import { useProfile } from "@/core/identity/profile";
import { randomSeed } from "@/core/rng";
import { isMuted, setMuted, sfx } from "@/core/audio/sfx";
import { Button } from "@/ui/Button";
import { EXAMS, EXPLORE_MINUTES, REGIONS, TREATMENTS, getCase, getTreatment, type GuardiaCase, type Region, type Vitals } from "./cases";
import type { ScenePulse } from "./ErScene";
import { signsOf } from "./signs";

const ErScene = lazy(() => import("./ErScene"));
import { DX_MINUTES, MAX_MINUTES, actorId, createState, keysOf, reduce, vitalsAt, type GAction, type GIntent, type GState, type PatientState } from "./engine";
import "./guardia.css";

/** Segundos reales por minuto de juego con el reloj en tiempo real */
const TICK_SECONDS = 6;

type Tab = "physical" | "exams" | "treat" | "dx";

export default function GuardiaGame({ room, localPlayers, options, onExit }: GameProps) {
  const hostCareer = useProfile((s) => s.career);
  const setupOpts = () => ({
    career: (typeof options?.career === "string" && options.career !== "all" ? options.career : room ? hostCareer : null) as CareerId | null,
    level: typeof options?.level === "number" ? options.level : 0,
    count: typeof options?.count === "number" ? options.count : 3,
    realtime: typeof options?.realtime === "boolean" ? options.realtime : true
  });

  const [state, setState] = useState<GState | null>(() => {
    if (room) return (room.lastState() as GState | undefined) ?? null;
    return createState({ seed: randomSeed(), players: localPlayers?.length ? localPlayers : [{ id: "local-0", name: "Tú" }], ...setupOpts() });
  });
  const [muted, setMutedState] = useState(isMuted());
  const [tab, setTab] = useState<Tab>("physical");
  // hallazgo del examen físico enfocado por la cámara 3D
  const [focus, setFocus] = useState<string | null>(null);
  const exploredCount = state?.patient.explored.length ?? 0;
  const prevExplored = useRef(exploredCount);
  useEffect(() => {
    setFocus(null);
  }, [state?.index]);
  useEffect(() => {
    // al examinar una región, la cámara se acerca a su primer hallazgo
    const s = stateRef.current;
    if (s && exploredCount > prevExplored.current) {
      const region = s.patient.explored[s.patient.explored.length - 1];
      const first = signsOf(s.patient.caseId).find((x) => x.region === region);
      if (first) setFocus(first.id);
    }
    prevExplored.current = exploredCount;
  }, [exploredCount]);
  const stateRef = useRef(state);
  stateRef.current = state;

  // --- sala: el anfitrión es la autoridad ------------------------------------
  useEffect(() => {
    if (!room) return;
    const offState = room.onState((s) => setState(s as GState));
    const offAction = room.onAction((a) => {
      if (!room.isHost || !stateRef.current) return;
      const next = reduce(stateRef.current, a as GAction);
      if (next !== stateRef.current) room.publishState(next);
    });
    if (room.isHost && !room.lastState()) {
      room.publishState(createState({ seed: randomSeed(), players: room.members.slice(0, 4).map((m) => ({ id: m.id, name: m.name })), ...setupOpts() }));
    }
    return () => {
      offState();
      offAction();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  const dispatch = useCallback(
    (a: GIntent) => {
      const s = stateRef.current;
      if (!s) return;
      const action = { ...a, by: room ? room.me.id : actorId(s) } as GAction;
      if (room) room.sendAction(action);
      else setState(reduce(s, action));
    },
    [room]
  );

  // --- reloj en tiempo real (lo corre este dispositivo o el anfitrión) ----------
  const ticking = !!state && state.realtime && state.phase === "active" && (!room || room.isHost);
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => dispatch({ type: "tick" }), TICK_SECONDS * 1000);
    return () => clearInterval(id);
  }, [ticking, dispatch]);

  // --- sonidos según el último evento ---------------------------------------
  const lastEvent = state?.patient.events[0];
  useEffect(() => {
    if (!lastEvent) return;
    if (lastEvent.tone === "good") sfx.ok();
    else if (lastEvent.tone === "bad") sfx.bad();
    else sfx.click();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvent?.id]);

  useEffect(() => {
    if (state?.phase === "over") sfx.win();
  }, [state?.phase]);

  if (!state) {
    return (
      <div className="container gd-wait">
        <p className="muted">Esperando a que el anfitrión abra la guardia</p>
      </div>
    );
  }

  const c = getCase(state.patient.caseId);
  const coop = state.players.length > 1;
  const turnPlayer = state.players[state.turn % state.players.length];
  const canAct = room ? turnPlayer.id === room.me.id : true;
  const isHost = !room || room.isHost;

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  const playAgain = () => {
    const fresh = createState({ seed: randomSeed(), players: state.players, ...setupOpts(), realtime: state.realtime });
    if (room) room.isHost && room.publishState(fresh);
    else setState(fresh);
  };

  return (
    <div className="gd">
      <header className="gd__bar container">
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} onClick={onExit}>
          Salir
        </Button>
        <div className="gd__title">
          <strong>Guardia</strong>
          <span className="subtle">
            Paciente {Math.min(state.index + 1, state.caseIds.length)} de {state.caseIds.length}
          </span>
        </div>
        <div className="spacer" />
        {room && (
          <span className="badge badge--accent">
            <Wifi size={14} /> Sala {room.code}
          </span>
        )}
        <Button variant="ghost" size="sm" iconOnly icon={muted ? <VolumeX size={18} /> : <Volume2 size={18} />} onClick={toggleMute} aria-label="Sonido" />
      </header>

      {state.phase === "brief" && (
        <main className="gd__layout gd__layout--brief container">
          <Scene key={`arrive-${state.index}`} c={c} p={state.patient} arriving canExplore={false} />
          <Brief c={c} state={state} onStart={() => dispatch({ type: "start" })} />
        </main>
      )}
      {state.phase === "active" && (
        <main className="gd__layout container">
          <section className="gd__left">
            <Scene
              c={c}
              p={state.patient}
              canExplore={canAct}
              onRegion={(region) => {
                dispatch({ type: "explore", region });
                setTab("physical");
              }}
              focus={focus}
              onFocus={setFocus}
            />
            <Monitor c={c} p={state.patient} realtime={state.realtime} />
            <PatientCard c={c} />
          </section>
          <section className="gd__right">
            {coop && (
              <div className={`gd-turn ${canAct ? "is-mine" : ""}`}>
                <Users size={16} />
                {room ? (canAct ? "Te toca decidir" : `Decide ${turnPlayer.name}`) : `Decide ${turnPlayer.name}`}
                <span className="gd-turn__team">{state.players.map((pl) => pl.name).join(" · ")}</span>
              </div>
            )}
            <Actions c={c} p={state.patient} tab={tab} setTab={setTab} canAct={canAct} dispatch={dispatch} onFocus={setFocus} />
            <Timeline p={state.patient} />
          </section>
        </main>
      )}
      {state.phase === "debrief" && <Debrief c={c} state={state} onNext={() => dispatch({ type: "next" })} />}
      {state.phase === "over" && <Summary state={state} isHost={isHost} onAgain={playAgain} onExit={onExit} />}
    </div>
  );
}

/* --------------------------------------------------------------- llegada */

function Brief({ c, state, onStart }: { c: GuardiaCase; state: GState; onStart: () => void }) {
  return (
    <div className="gd-brief">
      <div className="panel panel--pad stack" style={{ ["--gap" as string]: "16px" }}>
        <span className="eyebrow">Ingresa a emergencia · paciente {state.index + 1} de {state.caseIds.length}</span>
        <h1>{c.title}</h1>
        <PatientCard c={c} />
        <ul className="gd-rules subtle">
          <li>Toca al paciente para examinarlo ({EXPLORE_MINUTES} min por región): el examen físico orienta qué pedir.</li>
          <li>Cada examen y tratamiento consume minutos; el diagnóstico, {DX_MINUTES}.</li>
          <li>Mientras falte lo esencial, el paciente empeora. Tienes {MAX_MINUTES} minutos.</li>
          <li>Se estabiliza con el tratamiento completo y el diagnóstico correcto.</li>
          {state.realtime && <li>El reloj corre en tiempo real: 1 minuto cada {TICK_SECONDS} segundos.</li>}
        </ul>
        <Button variant="primary" size="lg" icon={<Stethoscope size={18} />} onClick={onStart}>
          Recibir al paciente
        </Button>
      </div>
    </div>
  );
}

/** Escena 3D con su respaldo de carga; el pulso marca la última acción en el cuerpo */
function Scene({
  c,
  p,
  arriving,
  canExplore,
  onRegion,
  focus,
  onFocus
}: {
  c: GuardiaCase;
  p: PatientState;
  arriving?: boolean;
  canExplore: boolean;
  onRegion?: (r: Region) => void;
  focus?: string | null;
  onFocus?: (id: string | null) => void;
}) {
  const last = p.events.find((e) => e.ref);
  const pulse: ScenePulse | null = last?.ref ? { id: last.id, ref: last.ref, tone: last.tone } : null;
  return (
    <div className={`gd-scene ${p.stability < 25 ? "is-critical" : ""}`}>
      <Suspense fallback={<div className="gd-scene__loading">Preparando la sala</div>}>
        <ErScene
          c={c}
          stability={p.stability}
          vitals={vitalsAt(c, p.stability, p.minutes)}
          exams={p.exams}
          treatments={p.treatments}
          explored={p.explored}
          pulse={pulse}
          canExplore={canExplore}
          onRegion={onRegion}
          focus={focus}
          onFocus={onFocus}
          arriving={arriving}
        />
      </Suspense>
      {canExplore && p.explored.length === 0 && <span className="gd-scene__hint"><Hand size={14} /> Toca al paciente para examinarlo · arrastra para girar</span>}
    </div>
  );
}

function PatientCard({ c }: { c: GuardiaCase }) {
  const { patient } = c;
  return (
    <div className="gd-patient">
      <div className="gd-patient__head">
        <span className="gd-patient__avatar">{patient.name.charAt(0)}</span>
        <div>
          <strong>{patient.name}</strong>
          <span className="subtle">
            {patient.age} años · {patient.sex === "F" ? "mujer" : "varón"}
          </span>
        </div>
      </div>
      <p className="gd-patient__complaint">“{patient.complaint}”</p>
      <p className="muted">{patient.story}</p>
    </div>
  );
}

/* ---------------------------------------------------------------- monitor */

const ALARM: Record<keyof Vitals, (v: number) => boolean> = {
  hr: (v) => v < 50 || v > 110,
  sbp: (v) => v < 90 || v > 160,
  dbp: (v) => v > 105,
  rr: (v) => v < 10 || v > 24,
  spo2: (v) => v < 92,
  temp: (v) => v >= 38.5 || v < 35
};

function Monitor({ c, p, realtime }: { c: GuardiaCase; p: PatientState; realtime: boolean }) {
  const v = vitalsAt(c, p.stability, p.minutes);
  const critical = p.stability < 25;
  const left = MAX_MINUTES - p.minutes;
  return (
    <div className={`gd-monitor ${critical ? "is-critical" : ""}`}>
      <div className="gd-monitor__top">
        <span className="gd-monitor__clock">
          <Clock size={14} /> {p.minutes} / {MAX_MINUTES} min
        </span>
        {realtime && <span className="gd-monitor__live">EN VIVO</span>}
        <span className="spacer" />
        <span className={`gd-monitor__left ${left <= 10 ? "is-urgent" : ""}`}>quedan {left} min</span>
      </div>
      <Ecg hr={v.hr} critical={critical} />
      <div className="gd-vitals">
        <VitalBox label="FC" unit="lpm" value={v.hr} alarm={ALARM.hr(v.hr)} tone="green" icon={<HeartPulse size={14} />} />
        <VitalBox label="PA" unit="mmHg" value={`${v.sbp}/${v.dbp}`} alarm={ALARM.sbp(v.sbp) || ALARM.dbp(v.dbp)} tone="red" />
        <VitalBox label="SpO₂" unit="%" value={v.spo2} alarm={ALARM.spo2(v.spo2)} tone="cyan" />
        <VitalBox label="FR" unit="rpm" value={v.rr} alarm={ALARM.rr(v.rr)} tone="yellow" />
        <VitalBox label="T°" unit="°C" value={v.temp.toFixed(1)} alarm={ALARM.temp(v.temp)} tone="white" />
      </div>
      <div className="gd-stability" aria-label={`Estabilidad ${Math.round(p.stability)} de 100`}>
        <span>Estabilidad</span>
        <div className="gd-stability__bar">
          <i style={{ width: `${p.stability}%` }} className={p.stability < 25 ? "is-bad" : p.stability < 55 ? "is-mid" : "is-ok"} />
        </div>
        <strong>{Math.round(p.stability)}</strong>
      </div>
    </div>
  );
}

function VitalBox({ label, unit, value, alarm, tone, icon }: { label: string; unit: string; value: number | string; alarm: boolean; tone: string; icon?: React.ReactNode }) {
  return (
    <div className={`gd-vital gd-vital--${tone} ${alarm ? "is-alarm" : ""}`}>
      <span className="gd-vital__label">
        {icon} {label}
      </span>
      <strong>{value}</strong>
      <span className="gd-vital__unit">{unit}</span>
    </div>
  );
}

/** Trazo de ECG que se desplaza más rápido con la frecuencia cardíaca */
function Ecg({ hr, critical }: { hr: number; critical: boolean }) {
  const beat = "l14 0 l4 -6 l4 6 l6 0 l3 4 l4 -34 l4 40 l3 -10 l8 0 l6 -8 l6 8 l18 0";
  const path = `M0 40 ${Array.from({ length: 8 }, () => beat).join(" ")}`;
  return (
    <div className={`gd-ecg ${critical ? "is-critical" : ""}`} style={{ ["--beat" as string]: `${(60 / Math.max(30, hr)) * 4}s` }} aria-hidden>
      <svg viewBox="0 0 640 60" preserveAspectRatio="none">
        <path d={path} />
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------- acciones */

function Actions({ c, p, tab, setTab, canAct, dispatch, onFocus }: { c: GuardiaCase; p: PatientState; tab: Tab; setTab: (t: Tab) => void; canAct: boolean; dispatch: (a: GIntent) => void; onFocus: (id: string) => void }) {
  const signs = signsOf(c.id);
  return (
    <div className="panel gd-actions">
      <div className="gd-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "physical"} onClick={() => setTab("physical")}>
          <Hand size={16} /> Examen físico <small>{p.explored.length}/{REGIONS.length}</small>
        </button>
        <button role="tab" aria-selected={tab === "exams"} onClick={() => setTab("exams")}>
          <FlaskConical size={16} /> Exámenes <small>{p.exams.length}</small>
        </button>
        <button role="tab" aria-selected={tab === "treat"} onClick={() => setTab("treat")}>
          <Syringe size={16} /> Tratamiento <small>{p.treatments.length}</small>
        </button>
        <button role="tab" aria-selected={tab === "dx"} onClick={() => setTab("dx")}>
          <Activity size={16} /> Diagnóstico {p.dxOk && <CheckCircle2 size={14} color="var(--success)" />}
        </button>
      </div>
      {tab === "physical" && (
        <div className="gd-physical">
          {REGIONS.map((r) => {
            const done = p.explored.includes(r.id);
            if (!done)
              return (
                <button key={r.id} className="gd-region" disabled={!canAct} onClick={() => dispatch({ type: "explore", region: r.id })}>
                  <span className="gd-region__head">
                    <strong>{r.label}</strong>
                    <small>{EXPLORE_MINUTES} min</small>
                  </span>
                  <span className="gd-region__body">{r.what}</span>
                </button>
              );
            const found = signs.filter((x) => x.region === r.id);
            return (
              <div key={r.id} className="gd-region is-done">
                <span className="gd-region__head">
                  <strong>{r.label}</strong>
                  <small>Examinado</small>
                </span>
                <span className="gd-region__body">{c.physical[r.id] ?? r.normal}</span>
                {found.length > 0 && (
                  <span className="gd-region__signs">
                    {found.map((x) => (
                      <button key={x.id} className="gd-chip" onClick={() => onFocus(x.id)}>
                        <Search size={12} /> {x.label}
                      </button>
                    ))}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      {tab === "exams" && (
        <div className="gd-grid">
          {EXAMS.map((e) => {
            const done = p.exams.includes(e.id);
            return (
              <button key={e.id} className={`gd-act ${done ? "is-done" : ""}`} disabled={!canAct || done} onClick={() => dispatch({ type: "exam", id: e.id })}>
                <span>{e.label}</span>
                <small>{done ? "Pedido" : `${e.minutes} min`}</small>
              </button>
            );
          })}
        </div>
      )}
      {tab === "treat" && (
        <div className="gd-grid">
          {TREATMENTS.map((t) => {
            const done = p.treatments.includes(t.id);
            return (
              <button key={t.id} className={`gd-act ${done ? "is-done" : ""}`} disabled={!canAct || done} onClick={() => dispatch({ type: "treat", id: t.id })}>
                <span>{t.label}</span>
                <small>{done ? "Indicado" : `${t.minutes} min`}</small>
              </button>
            );
          })}
        </div>
      )}
      {tab === "dx" && (
        <div className="stack" style={{ ["--gap" as string]: "8px" }}>
          {p.dxOk ? (
            <p className="gd-dxok">
              <CheckCircle2 size={18} /> Diagnóstico confirmado: <strong>{c.diagnosis.correct}</strong>. {keysOf(c).length > p.covered.length && "Completa el tratamiento para estabilizarlo."}
            </p>
          ) : (
            <p className="subtle">Elegir un diagnóstico toma {DX_MINUTES} minutos. Si te equivocas, el paciente empeora.</p>
          )}
          {p.dxOptions.map((o, i) => {
            const tried = p.dxTried.includes(i);
            const ok = tried && o === c.diagnosis.correct;
            return (
              <button key={o} className={`option ${ok ? "is-correct" : tried ? "is-wrong" : ""}`} disabled={!canAct || tried || p.dxOk} onClick={() => dispatch({ type: "diagnose", index: i })}>
                <span className="option__key">{String.fromCharCode(65 + i)}</span>
                <span>{o}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Timeline({ p }: { p: PatientState }) {
  return (
    <div className="panel panel--pad gd-timeline">
      <h3>Historia clínica</h3>
      <ol>
        {p.events.map((e) => (
          <li key={e.id} className={`gd-ev gd-ev--${e.tone}`}>
            <span className="gd-ev__min">min {e.minute}</span>
            <div>
              <strong>{e.title}</strong>
              <p>{e.text}</p>
              {e.by && <small className="subtle">{e.by}</small>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------------------------------------------------------------- cierre */

function Stars({ n }: { n: number }) {
  return (
    <span className="gd-stars" aria-label={`${n} de 3 estrellas`}>
      {[1, 2, 3].map((i) => (
        <Star key={i} size={22} fill={i <= n ? "currentColor" : "none"} className={i <= n ? "is-on" : ""} />
      ))}
    </span>
  );
}

function Debrief({ c, state, onNext }: { c: GuardiaCase; state: GState; onNext: () => void }) {
  const p = state.patient;
  const r = state.results[state.results.length - 1];
  const saved = p.status === "saved";
  // una línea por cada clave; las alternativas válidas se muestran juntas
  const essentials = keysOf(c).map((key) => {
    const options = Object.entries(c.treatments).filter(([id, t]) => t.effect === "key" && (t.key ?? id) === key);
    const req = options.find(([, t]) => t.requires)?.[1].requires;
    return { key, label: options.map(([id]) => getTreatment(id).label).join(" o "), requires: req };
  });
  const last = state.index + 1 >= state.caseIds.length;
  return (
    <div className="container gd-brief">
      <div className="panel panel--pad stack" style={{ ["--gap" as string]: "16px" }}>
        <div className="row">
          {saved ? <CheckCircle2 size={30} color="var(--success)" /> : <XCircle size={30} color="var(--danger)" />}
          <div>
            <h2>{saved ? `${c.patient.name} está estable` : p.lostReason === "time" ? "Se acabó el tiempo" : `${c.patient.name} se complicó`}</h2>
            <p className="muted">
              {p.minutes} min · {r.score} puntos {p.harmful > 0 && `· ${p.harmful} ${p.harmful === 1 ? "indicación dañina" : "indicaciones dañinas"}`}
            </p>
          </div>
          <span className="spacer" />
          {saved && <Stars n={r.stars} />}
        </div>
        <div className="gd-debrief">
          <div>
            <span className="eyebrow">Diagnóstico</span>
            <p>
              <strong>{c.diagnosis.correct}</strong>. {c.diagnosis.explanation}
            </p>
          </div>
          {Object.keys(c.physical).length > 0 && (
            <div>
              <span className="eyebrow">Lo que había que encontrar al examinar</span>
              <ul className="gd-findings">
                {REGIONS.filter((r) => c.physical[r.id]).map((r) => (
                  <li key={r.id} className={p.explored.includes(r.id) ? "is-done" : ""}>
                    <strong>{r.label}:</strong> {c.physical[r.id]}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <span className="eyebrow">Lo esencial</span>
            <ul>
              {essentials.map((e) => {
                const done = p.covered.includes(e.key);
                return (
                  <li key={e.key} className={done ? "is-done" : ""}>
                    {done ? <CheckCircle2 size={14} /> : <XCircle size={14} />} {e.label}
                    {e.requires && <small className="subtle"> (antes: {EXAMS.find((x) => x.id === e.requires)?.label})</small>}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="gd-teach">
            <span className="eyebrow">Para recordar</span>
            <p>{c.teaching}</p>
          </div>
        </div>
        <Button variant="primary" size="lg" icon={<ChevronRight size={18} />} onClick={onNext}>
          {last ? "Ver resumen de la guardia" : "Siguiente paciente"}
        </Button>
      </div>
    </div>
  );
}

function Summary({ state, isHost, onAgain, onExit }: { state: GState; isHost: boolean; onAgain: () => void; onExit: () => void }) {
  const total = state.results.reduce((a, r) => a + r.score, 0);
  const saved = state.results.filter((r) => r.status === "saved").length;
  return (
    <div className="container gd-brief">
      <div className="panel panel--pad stack" style={{ ["--gap" as string]: "16px" }}>
        <div className="row">
          <Trophy size={30} color="var(--warning)" />
          <div>
            <h2>Fin de la guardia</h2>
            <p className="muted">
              {saved} de {state.results.length} pacientes estabilizados · {total} puntos
              {state.players.length > 1 && ` · equipo: ${state.players.map((p) => p.name).join(", ")}`}
            </p>
          </div>
        </div>
        <ul className="gd-summary">
          {state.results.map((r) => {
            const c = getCase(r.caseId);
            return (
              <li key={r.caseId} className={r.status === "saved" ? "is-ok" : "is-bad"}>
                {r.status === "saved" ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                <div>
                  <strong>{c.diagnosis.correct}</strong>
                  <span className="subtle">
                    {c.patient.name} · {r.minutes} min
                  </span>
                </div>
                {r.status === "saved" ? <Stars n={r.stars} /> : <span className="subtle">—</span>}
                <span className="gd-summary__pts">{r.score}</span>
              </li>
            );
          })}
        </ul>
        <div className="row">
          {isHost && (
            <Button variant="primary" icon={<RotateCcw size={18} />} onClick={onAgain}>
              Otra guardia
            </Button>
          )}
          <Button onClick={onExit}>Salir</Button>
        </div>
      </div>
    </div>
  );
}
