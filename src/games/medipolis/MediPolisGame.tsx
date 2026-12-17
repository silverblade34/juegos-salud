import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Ambulance, ArrowLeft, ArrowLeftRight, BookOpen, Bot, CheckCircle2, ChevronRight, CircleHelp, Crosshair, Crown, Dices, HelpCircle, Disc3, Flag, HeartPulse, Pause, PauseCircle, Play, RefreshCw, RotateCcw, ShieldCheck, Sparkles, Star, TriangleAlert, Trophy, Undo2, Volume2, VolumeX, Maximize2, Wifi, X, XCircle, Eye, ZoomIn, ZoomOut } from "lucide-react";
import type { GameProps } from "@/core/games/types";
import { getPack, PACKS } from "@/core/content/packs";
import type { Pack } from "@/core/content/schema";
import { randomSeed } from "@/core/rng";
import { isMuted, setMuted, sfx } from "@/core/audio/sfx";
import { Button } from "@/ui/Button";
import { Modal } from "@/ui/Modal";
import { Mascot, type MascotMood } from "@/ui/mascot/Mascot";
import { OptionList } from "@/ui/OptionList";
import { Die } from "./Die";
import { Character, CHARACTERS, type Mood } from "./Character";
import { QuestionVisualView } from "./QuestionVisuals";
import { activeWheel, actorId, botIntent, boardOf, createState, gridFor, GROUP_COLORS, reduce, RULES, standings, type BoardSize, type MAction, type MIntent, type MPlayer, type MState, type QuestionDifficulty, type Reaction, type Tile, type TileKind } from "./engine";
import "./medipolis.css";

/* ---------------------------------------------------------- geometría */

export function buildPath(grid: number): [row: number, col: number][] {
  const path: [row: number, col: number][] = [];
  for (let r = grid; r >= 1; r--) path.push([r, 1]);
  for (let c = 2; c <= grid; c++) path.push([1, c]);
  for (let r = 2; r <= grid; r++) path.push([r, grid]);
  for (let c = grid - 1; c >= 2; c--) path.push([grid, c]);
  return path;
}

const TILE_ICON: Record<TileKind, typeof Flag> = {
  start: Flag,
  question: CircleHelp,
  bonus: Star,
  rest: ShieldCheck,
  ambulance: Ambulance,
  complication: TriangleAlert,
  goal: HeartPulse
};

const DEFAULT_SKILL = 0.52;
/** Niveles de zoom del tablero (1 = tamaño normal); "fit" = ver todo */
// escritorio: 1 = tablero completo (como siempre) y se acerca desde ahí;
// celular: 1 = tablero de 760px que se recorre con el dedo, con opción de "ver todo"
const DESKTOP_ZOOMS = [1, 1.25, 1.5, 1.8, 2.2];
const MOBILE_ZOOMS = [0.55, 0.7, 0.85, 1, 1.2, 1.45, 1.75];
const MOBILE_DEFAULT = 3;
const MOBILE_BOARD = 760;
const DESKTOP_QUERY = "(min-width: 701px)";

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  useEffect(() => {
    const m = window.matchMedia(DESKTOP_QUERY);
    const on = () => setDesktop(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return desktop;
}
const STEP_MS = 320;
const DIE_MS = 1500;
const WHEEL_MS = 2200;
/** Tiempo para leer la respuesta y la explicación de un bot antes de seguir solo */
const BOT_REVIEW_MS = 6000;

/** Mueve las fichas casilla por casilla hasta la posición real (espera a que termine `paused` = dado) */
function useAnimatedPositions(state: MState | null, paused: boolean) {
  const [shown, setShown] = useState<number[]>(() => state?.players.map((p) => p.pos) ?? []);
  const target = state?.players.map((p) => p.pos) ?? [];
  const key = target.join(",");
  useEffect(() => {
    if (!state) return;
    if (shown.length !== target.length) {
      setShown(target);
      return;
    }
    if (paused) return;
    const id = window.setInterval(() => {
      setShown((prev) => {
        if (prev.length !== target.length) return target;
        let moved = false;
        const next = target.map((t, i) => {
          const v = prev[i];
          if (v === t) return v;
          moved = true;
          return v + Math.sign(t - v);
        });
        if (moved) sfx.hop();
        else clearInterval(id);
        return moved ? next : prev;
      });
    }, STEP_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, paused, state !== null]);
  return shown.length === target.length ? shown : target;
}

/** true mientras el dado está girando (tras cada tirada); se calcula en el mismo render */
function useRolling(nonce: number | undefined) {
  const [settled, setSettled] = useState(nonce);
  useEffect(() => {
    if (nonce === settled) return;
    const t = setTimeout(() => setSettled(nonce), DIE_MS);
    return () => clearTimeout(t);
  }, [nonce, settled]);
  return nonce !== settled;
}

/** `on` pasa a true solo tras `ms` de estar pedido (para ver a la ficha caer antes del modal) */
function useSettled(on: boolean, ms: number) {
  const [settled, setSettled] = useState(on);
  useEffect(() => {
    if (!on) return setSettled(false);
    const t = setTimeout(() => setSettled(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return on && settled;
}

/** Muestra la reacción (globo + gesto) cuando la ficha ya terminó de moverse */
function useReaction(r: Reaction | null, wait: boolean) {
  const [shown, setShown] = useState<Reaction | null>(null);
  const last = useRef(r?.id);
  useEffect(() => {
    if (!r || wait || r.id === last.current) return;
    last.current = r.id;
    setShown(r);
    const t = setTimeout(() => setShown((x) => (x?.id === r.id ? null : x)), 2200);
    return () => clearTimeout(t);
  }, [r, wait]);
  return shown;
}

/* ================================================================ juego */

/** Preguntas vistas en este dispositivo (por pack): la próxima partida empieza por otras */
const SEEN_KEY = (packId: string) => `saludplay.medipolis.seen.${packId}`;
const SEEN_MAX = 200;
function seenQuestions(packId: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY(packId)) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function markSeen(packId: string, qId: string) {
  try {
    const list = [qId, ...seenQuestions(packId).filter((x) => x !== qId)].slice(0, SEEN_MAX);
    localStorage.setItem(SEEN_KEY(packId), JSON.stringify(list));
  } catch {
    /* sin almacenamiento */
  }
}

/** El tutorial se muestra una sola vez por dispositivo */
const TUTORIAL_KEY = "saludplay.medipolis.tutorial";
function tutorialSeen() {
  try {
    return localStorage.getItem(TUTORIAL_KEY) === "1";
  } catch {
    return false;
  }
}
function markTutorialSeen() {
  try {
    localStorage.setItem(TUTORIAL_KEY, "1");
  } catch {
    /* sin almacenamiento */
  }
}

/** Arrastrar con el mouse para recorrer el tablero (en táctil se usa el scroll nativo) */
function useDragPan(ref: React.RefObject<HTMLDivElement | null>) {
  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  return {
    dragging,
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
        const box = ref.current;
        if (!box || e.pointerType !== "mouse" || e.button !== 0) return;
        drag.current = { x: e.clientX, y: e.clientY, l: box.scrollLeft, t: box.scrollTop };
        box.setPointerCapture(e.pointerId);
        setDragging(true);
      },
      onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
        const box = ref.current;
        const d = drag.current;
        if (!box || !d) return;
        box.scrollLeft = d.l - (e.clientX - d.x);
        box.scrollTop = d.t - (e.clientY - d.y);
      },
      onPointerUp: () => {
        drag.current = null;
        setDragging(false);
      },
      onPointerCancel: () => {
        drag.current = null;
        setDragging(false);
      }
    }
  };
}

export default function MediPolisGame({ room, localPlayers, options, packId, onExit }: GameProps) {
  const basePack: Pack = getPack(packId ?? "") ?? PACKS[0];
  const skill = typeof options?.botSkill === "number" ? options.botSkill : DEFAULT_SKILL;
  const rounds = typeof options?.rounds === "number" ? options.rounds : RULES.defaultRounds;

  const optSrc = room?.options ?? options;
  const boardSize = (optSrc?.boardSize === "small" || optSrc?.boardSize === "medium" || optSrc?.boardSize === "large" ? optSrc.boardSize : "large") as BoardSize;
  const difficulty = (optSrc?.difficulty === "easy" || optSrc?.difficulty === "medium" || optSrc?.difficulty === "hard" ? optSrc.difficulty : "hard") as QuestionDifficulty;

  const [state, setState] = useState<MState | null>(() => {
    if (room) return (room.lastState() as MState | undefined) ?? null;
    const chars = typeof options?.chars === "string" ? options.chars.split(",").map(Number) : [];
    const players = (localPlayers ?? []).map((pl, i) => ({ ...pl, char: Number.isFinite(chars[i]) ? chars[i] : undefined }));
    return createState({ seed: randomSeed(), pack: basePack, players, maxRounds: rounds, boardSize, difficulty, avoid: seenQuestions(basePack.id) });
  });
  // las preguntas salen del pack con el que se creó la partida (el del anfitrión)
  const pack: Pack = (state && getPack(state.packId)) || basePack;
  const [muted, setMutedState] = useState(isMuted());
  // Pulsito explica el juego solo la primera vez en este dispositivo
  const [help, setHelp] = useState(() => !tutorialSeen());
  const desktop = useIsDesktop();
  const ZOOMS = desktop ? DESKTOP_ZOOMS : MOBILE_ZOOMS;
  const defaultZoom = desktop ? 0 : MOBILE_DEFAULT;
  const [zoom, setZoom] = useState<number | "fit">(defaultZoom);
  useEffect(() => setZoom(defaultZoom), [defaultZoom]);
  // en escritorio sin zoom se ve todo el tablero con el dado al centro (como antes)
  const zoomed = !desktop || zoom !== 0;
  const scrollRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const pan = useDragPan(scrollRef);
  const stateRef = useRef(state);
  stateRef.current = state;

  // --- sincronización con la sala (el anfitrión es la autoridad) --------------
  useEffect(() => {
    if (!room) return;
    const offState = room.onState((s) => setState(s as MState));
    // el estado pudo llegar entre el primer render y esta suscripción
    const latest = room.lastState() as MState | undefined;
    if (latest) setState((cur) => (cur === latest ? cur : latest));
    const offAction = room.onAction((a) => {
      const cur = stateRef.current;
      if (!room.isHost || !cur) return;
      const next = reduce(cur, a as MAction, getPack(cur.packId) ?? basePack);
      if (next !== cur) room.publishState(next);
    });
    if (room.isHost && !room.lastState()) {
      room.publishState(
        createState({
          seed: randomSeed(),
          pack: basePack,
          players: room.members.slice(0, 4).map((m) => ({ id: m.id, name: m.name, char: m.char })),
          maxRounds: rounds,
          boardSize,
          difficulty,
          avoid: seenQuestions(basePack.id)
        })
      );
    }
    return () => {
      offState();
      offAction();
    };
  }, [room, basePack, rounds, boardSize, difficulty]);

  // recordar las preguntas que salen (en todos los dispositivos) para no repetirlas la próxima vez
  const seenQ = state?.pending.kind === "question" ? state.pending.qIndex : null;
  const seenPack = state?.packId;
  useEffect(() => {
    if (seenQ === null || !seenPack) return;
    const q = getPack(seenPack)?.questions[seenQ];
    if (q) markSeen(seenPack, q.id);
  }, [seenQ, seenPack]);

  // invitado sin estado (se perdió un mensaje): pedirlo de nuevo hasta recibirlo
  const hasState = state !== null;
  useEffect(() => {
    if (!room || room.isHost || hasState) return;
    room.requestSync();
    const id = window.setInterval(() => room.requestSync(), 2000);
    return () => clearInterval(id);
  }, [room, hasState]);

  // al volver a la app (el celular suspende la conexión en segundo plano) resincronizar
  useEffect(() => {
    if (!room) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") room.requestSync();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [room]);

  const dispatch = useCallback(
    (a: MIntent, asBot = false) => {
      const s = stateRef.current;
      if (!s) return;
      const action = { ...a, by: room && !asBot ? room.me.id : actorId(s) } as MAction;
      if (room) room.sendAction(action);
      else setState(reduce(s, action, pack));
    },
    [room, pack]
  );

  const rolling = useRolling(state?.die?.nonce);
  const shown = useAnimatedPositions(state, rolling);
  const animating = rolling || (state ? shown.some((v, i) => v !== state.players[i].pos) : false);
  const reaction = useReaction(state?.reaction ?? null, animating);
  const modalReady = useSettled(!!state && !animating && state.pending.kind !== "roll", 700);

  // --- bots (solo en este dispositivo) ----------------------------------------
  // cuando un bot ya respondió, el jugador puede pausar para estudiar esa pregunta
  const botAnswered = !room && !!state && state.players[state.current].bot && state.pending.kind === "question" && state.pending.chosen !== undefined;
  const reviewKey = botAnswered ? `${state!.current}-${(state!.pending as { qIndex: number }).qIndex}-${state!.seq}` : "";
  const [studyPaused, setStudyPaused] = useState(false);
  useEffect(() => setStudyPaused(false), [reviewKey]);
  useEffect(() => {
    if (room || !state || animating || help) return;
    if (botAnswered && studyPaused) return;
    const intent = botIntent(state, pack, skill);
    if (!intent) return;
    const p = state.pending;
    const delay = p.kind === "roll" ? 800 : p.kind === "question" ? (p.chosen === undefined ? 1800 : BOT_REVIEW_MS + 700) : p.kind === "wheel" ? (p.slot === undefined ? 1100 : WHEEL_MS + 1200) : 1300;
    const t = setTimeout(() => {
      if (intent.type === "roll") sfx.roll();
      dispatch(intent, true);
    }, delay);
    return () => clearTimeout(t);
  }, [state, animating, room, pack, skill, dispatch, help, botAnswered, studyPaused]);

  const grid = state ? gridFor(state.boardSize) : 10;
  const path = buildPath(grid);
  const tiles = boardOf(state ?? { boardSize: "large" });
  const lastIdx = tiles.length - 1;

  // cámara: centra la casilla de la ficha del turno (paso a paso mientras avanza)
  const focusTile = useCallback((idx: number, smooth = true) => {
    const box = scrollRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-tile="${idx}"]`);
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const hud = hudRef.current?.offsetHeight ?? 0;
    // el personaje está de pie sobre la casilla: apuntar un poco más arriba
    const x = box.scrollLeft + (r.left + r.width / 2) - (b.left + b.width / 2);
    const y = box.scrollTop + (r.top + r.height * 0.1) - (b.top + (b.height - hud) / 2);
    box.scrollTo({ left: x, top: y, behavior: smooth ? "smooth" : "auto" });
  }, []);
  const followPos = state ? (shown[state.current] ?? state.players[state.current].pos) : 0;
  const firstFocus = useRef(true);
  useEffect(() => {
    if (!hasState) return;
    focusTile(followPos, !firstFocus.current);
    firstFocus.current = false;
  }, [followPos, state?.current, hasState, focusTile]);

  // zoom: conserva el punto del tablero que estaba al centro de la vista
  const zoomAnchor = useRef<{ fx: number; fy: number } | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const applyZoom = useCallback((next: number | "fit") => {
    const box = scrollRef.current;
    const board = box?.querySelector<HTMLElement>(".mp-board");
    if (box && board) {
      const b = box.getBoundingClientRect();
      const r = board.getBoundingClientRect();
      const hud = hudRef.current?.offsetHeight ?? 0;
      zoomAnchor.current = { fx: (b.left + b.width / 2 - r.left) / r.width, fy: (b.top + (b.height - hud) / 2 - r.top) / r.height };
    }
    setZoom(next);
  }, []);
  const stepZoom = useCallback(
    (dir: 1 | -1) => {
      const z = zoomRef.current;
      if (z === "fit") {
        // desde "ver todo": ir al primer nivel más grande (o más chico) que el tamaño actual
        const stage = scrollRef.current?.querySelector<HTMLElement>(".mp-stage");
        const ratio = stage ? stage.clientWidth / MOBILE_BOARD : 0.6;
        const i = dir > 0 ? MOBILE_ZOOMS.findIndex((v) => v > ratio + 0.02) : -1;
        if (i >= 0) applyZoom(i);
        return;
      }
      const levels = window.matchMedia(DESKTOP_QUERY).matches ? DESKTOP_ZOOMS : MOBILE_ZOOMS;
      const i = Math.min(levels.length - 1, Math.max(0, z + dir));
      if (i !== z) applyZoom(i);
    },
    [applyZoom]
  );
  useLayoutEffect(() => {
    const a = zoomAnchor.current;
    const box = scrollRef.current;
    const board = box?.querySelector<HTMLElement>(".mp-board");
    zoomAnchor.current = null;
    if (!a || !box || !board) return;
    const b = box.getBoundingClientRect();
    const r = board.getBoundingClientRect();
    const hud = hudRef.current?.offsetHeight ?? 0;
    box.scrollLeft += r.left + a.fx * r.width - (b.left + b.width / 2);
    box.scrollTop += r.top + a.fy * r.height - (b.top + (b.height - hud) / 2);
  }, [zoom]);
  // Ctrl + rueda / pellizco en el trackpad = zoom (React registra la rueda como pasiva)
  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) < 40) return;
      stepZoom(acc < 0 ? 1 : -1);
      acc = 0;
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [stepZoom, hasState]);

  // --- efectos de sonido -----------------------------------------------------
  const pendingKey = state ? `${state.pending.kind}-${"chosen" in state.pending ? state.pending.chosen : ""}-${state.current}` : "";
  useEffect(() => {
    if (!state) return;
    const p = state.pending;
    if (p.kind === "question" && p.chosen !== undefined) (p.correct ? sfx.ok : sfx.bad)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey]);
  // en sala, quien mira la jugada de otro puede ocultar el popup hasta que cambie la jugada
  const pendSig = state ? `${state.current}:${JSON.stringify(state.pending)}` : "";
  const [hiddenSig, setHiddenSig] = useState("");
  const over = state?.pending.kind === "over";
  useEffect(() => {
    if (over && !animating) sfx.win();
  }, [over, animating]);

  if (!state) {
    return (
      <div className="container mp-wait">
        <Mascot mood="run" size={110} title="" />
        <p className="muted">Conectando con la partida del anfitrión…</p>
        <Button variant="ghost" size="sm" icon={<RefreshCw size={16} />} onClick={() => room?.requestSync()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const current = state.players[state.current];
  const canAct = room ? current.id === room.me.id : !current.bot;
  const p = state.pending;
  const hidden = !!room && !canAct && hiddenSig === pendSig;
  const showModal = modalReady && !hidden;
  const onHide = room && !canAct && p.kind !== "over" ? () => setHiddenSig(pendSig) : undefined;
  const canRoll = canAct && p.kind === "roll" && !animating;
  const lastEvent = state.log[0];

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  const roll = () => {
    if (!canRoll) return;
    sfx.roll();
    dispatch({ type: "roll" });
  };

  const playAgain = () => {
    const fresh = createState({
      seed: randomSeed(),
      pack,
      players: state.players.map((pl) => ({ id: pl.id, name: pl.name, bot: pl.bot, char: pl.char })),
      maxRounds: state.maxRounds,
      boardSize: state.boardSize,
      difficulty: state.difficulty,
      avoid: seenQuestions(pack.id)
    });
    if (room) room.isHost && room.publishState(fresh);
    else setState(fresh);
  };

  const moodOf = (pl: MPlayer): Mood => (over && pl.id === (p as { winnerId: string }).winnerId ? "happy" : reaction?.playerId === pl.id ? reaction.mood : "neutral");

  return (
    <div className="mp">
      <header className="mp__bar container">
        <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} onClick={onExit}>
          Salir
        </Button>
        <div className="mp__title">
          <strong>MediPolis</strong>
          <span className="subtle">{pack.title}</span>
        </div>
        <div className="spacer" />
        <span className="badge">
          Ronda {Math.min(state.round, state.maxRounds)}/{state.maxRounds}
        </span>
        {room && (
          <span className="badge badge--accent">
            <Wifi size={14} /> Sala {room.code}
          </span>
        )}
        <Button variant="ghost" size="sm" iconOnly icon={<HelpCircle size={18} />} onClick={() => setHelp(true)} aria-label="Cómo se juega" />
        <Button variant="ghost" size="sm" iconOnly icon={muted ? <VolumeX size={18} /> : <Volume2 size={18} />} onClick={toggleMute} aria-label="Sonido" />
      </header>

      <main className="mp__layout container">
        <div className={`mp-view ${zoom === "fit" ? "is-far" : ""} ${zoomed ? "is-zoomed" : ""}`} style={{ ["--z" as string]: zoom === "fit" ? 1 : (ZOOMS[zoom] ?? 1) }}>
          <div className={`mp-scroll ${pan.dragging ? "is-dragging" : ""}`} ref={scrollRef} {...pan.handlers}>
            <div className="mp-stage">
              <div className="mp-board" style={{ gridTemplateColumns: `repeat(${grid}, 1fr)`, gridTemplateRows: `repeat(${grid}, 1fr)` }}>
                {path.map(([r, c], i) => (
                  <BoardTile key={i} index={i} tile={tiles[i]} state={state} occupied={shown.includes(i)} style={{ gridRow: r, gridColumn: c }} />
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

                <div className="mp-pawns" aria-hidden>
                  {state.players.map((pl, i) => {
                    const pos = shown[i] ?? pl.pos;
                    const [r, c] = path[pos] ?? [grid, 1];
                    const same = state.players.map((_, j) => j).filter((j) => (shown[j] ?? state.players[j].pos) === pos);
                    const k = same.indexOf(i);
                    const n = same.length;
                    const dx = n > 1 ? (k - (n - 1) / 2) * (30 / grid) : 0;
                    const dy = n > 2 && k % 2 ? 1.6 : 0;
                    const mood = moodOf(pl);
                    const react = reaction?.playerId === pl.id ? reaction : null;
                    return (
                      <div
                        key={pl.id}
                        className={`mp-pawn ${i === state.current && !over ? "is-current" : ""} ${n > 1 ? "is-crowded" : ""}`}
                        style={{
                          ["--c" as string]: pl.color,
                          width: `${(n > 1 ? 72 : 95) / grid}%`,
                          left: `${((c - 0.5) / grid) * 100 + dx}%`,
                          top: `${((r - 0.16) / grid) * 100 + dy}%`,
                          zIndex: r * 10 + k
                        }}
                      >
                        <div className="mp-pawn__shadow" />
                        <div className="mp-pawn__stand">
                          <div className={`mp-pawn__bubble ${react ? "is-on" : ""}`}>{react?.text}</div>
                          <div className="mp-pawn__bob">
                            <div key={`${pos}-${react?.id ?? 0}`} className={`mp-pawn__jump ${react ? `is-${react.mood}` : "is-hop"}`}>
                              <Character char={pl.char} mood={mood} />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="mp-cam">
            {zoomed && (
              <button type="button" onClick={() => focusTile(followPos)} aria-label="Centrar en la ficha del turno" title="Centrar en la ficha del turno">
                <Crosshair size={18} />
              </button>
            )}
            <div className="mp-cam__zoom" role="group" aria-label="Zoom del tablero">
              <button type="button" onClick={() => stepZoom(1)} disabled={zoom === ZOOMS.length - 1} aria-label="Acercar" title="Acercar (Ctrl + rueda)">
                <ZoomIn size={18} />
              </button>
              <span className="mp-cam__level">{zoom === "fit" ? "Todo" : `${Math.round((ZOOMS[zoom] ?? 1) * 100)}%`}</span>
              <button type="button" onClick={() => stepZoom(-1)} disabled={zoom === 0} aria-label="Alejar" title="Alejar (Ctrl + rueda)">
                <ZoomOut size={18} />
              </button>
            </div>
            {!desktop && (
              <button type="button" className={zoom === "fit" ? "is-on" : ""} onClick={() => applyZoom(zoom === "fit" ? MOBILE_DEFAULT : "fit")} aria-label="Ver todo el tablero" title={zoom === "fit" ? "Volver al zoom normal" : "Ver todo el tablero"}>
                <Maximize2 size={17} />
              </button>
            )}
          </div>

          <div className="mp-hud" ref={hudRef}>
            <button className={`mp-hud__die ${rolling ? "is-rolling" : ""}`} onClick={roll} disabled={!canRoll} aria-label="Tirar el dado">
              <Die value={state.die?.v ?? 6} nonce={state.die?.nonce ?? 0} />
            </button>
            <div className="mp-hud__main">
              <div className="mp-hud__turn" style={{ ["--c" as string]: current.color }}>
                <Character char={current.char} className="mp-mini" />
                <span>
                  Turno de <strong>{current.name}</strong>
                  {room?.me.id === current.id && " (tú)"}
                </span>
              </div>
              <Button variant="primary" icon={current.bot ? <Bot size={18} /> : <Dices size={18} />} disabled={!canRoll} onClick={roll}>
                {current.bot ? `${current.name} está jugando` : canAct ? "Tirar el dado" : `Esperando a ${current.name}`}
              </Button>
              <div className={`mp-hud__event log--${lastEvent.tone}`}>
                <Mascot mood={narratorMood(lastEvent.tone, rolling)} size={28} title="" />
                <p>{rolling ? "¡Rodando…!" : lastEvent.text}</p>
              </div>
            </div>
          </div>
        </div>

        <aside className="mp__side">
          <section className="mp-box">
            <h3>Carrera</h3>
            {state.players.map((pl, i) => (
              <PlayerRow key={pl.id} player={pl} pos={shown[i] ?? pl.pos} last={lastIdx} current={i === state.current && !over} me={room?.me.id === pl.id} />
            ))}
          </section>
          <section className="mp-box">
            <h3>Casillas</h3>
            <ul className="mp-legend">
              {GROUP_COLORS.map((g, gi) => (
                <li key={gi} style={{ ["--g" as string]: g }}>
                  <span className="mp-legend__chip">
                    <CircleHelp size={13} />
                  </span>
                  <span>{state.topics[gi]}</span>
                </li>
              ))}
              <li className="mp-legend__k mp-legend__k--bonus">
                <span className="mp-legend__chip"><Star size={13} /></span>
                <span>Pregunta de oro: si aciertas avanzas {RULES.bonusAdvance}, si fallas no pasa nada</span>
              </li>
              <li className="mp-legend__k mp-legend__k--complication">
                <span className="mp-legend__chip"><TriangleAlert size={13} /></span>
                <span>Complicación: giras la ruleta sin pregunta</span>
              </li>
              <li className="mp-legend__k mp-legend__k--ambulance">
                <span className="mp-legend__chip"><Ambulance size={13} /></span>
                <span>Ambulancia: avanzas {RULES.ambulanceAdvance} casillas</span>
              </li>
              <li className="mp-legend__k mp-legend__k--rest">
                <span className="mp-legend__chip"><ShieldCheck size={13} /></span>
                <span>Refugio: zona segura</span>
              </li>
            </ul>
            <p className="subtle mp__hint">Al retroceder no se activa la casilla donde caes.</p>
          </section>
          <section className="mp-box mp__log">
            <h3>Bitácora</h3>
            <ol>
              {state.log.slice(0, 14).map((l) => (
                <li key={l.id} className={`log--${l.tone}`}>
                  {l.text}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </main>

      {help && <HowTo onClose={() => setHelp(false)} />}
      {modalReady && hidden && !help && (
        <button type="button" className="mp-peek" onClick={() => setHiddenSig("")}>
          <Eye size={16} /> Ver la jugada de {current.name}
        </button>
      )}
      {showModal && !help && <TurnModal state={state} tiles={tiles} pack={pack} canAct={canAct} dispatch={dispatch} onPlayAgain={playAgain} onExit={onExit} isHost={!room || room.isHost} onHide={onHide}
          botReview={botAnswered ? { key: reviewKey, paused: studyPaused, onPause: () => setStudyPaused(true), onResume: () => { setStudyPaused(false); dispatch({ type: "continue" }, true); } } : null}
        />
      }
    </div>
  );
}

const narratorMood = (tone: string, rolling: boolean): MascotMood => (rolling ? "run" : tone === "good" || tone === "gold" ? "happy" : tone === "bad" ? "think" : "idle");

/* ------------------------------------------------- Pulsito explica el juego */

const HOWTO: { mood: MascotMood; title: string; text: string; icon: typeof Flag }[] = [
  { mood: "wave", title: "¡Hola! Soy Pulsito", text: "Vamos a correr por el hospital. Gana quien llegue primero al Alta médica.", icon: HeartPulse },
  { mood: "run", title: "Tira el dado", text: "Avanza lo que marque el dado y responde la pregunta de la casilla donde caes. Arrastra el tablero para recorrerlo.", icon: Dices },
  { mood: "happy", title: "¿Acertaste? Te quedas", text: "Si fallas, giras la ruleta: puedes retroceder, perder un turno… o salvarte.", icon: Disc3 },
  { mood: "think", title: "Casillas especiales", text: "Estrella: avanzas 2 si aciertas. Ambulancia: avanzas 3. Alerta: giras la ruleta. Escudo: zona segura.", icon: Star }
];

function HowTo({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  // ya se mostró una vez: no volver a abrirlo solo en este dispositivo
  useEffect(markTutorialSeen, []);
  const step = HOWTO[i];
  const last = i === HOWTO.length - 1;
  const Icon = step.icon;
  return (
    <Modal accent="#f4606f" onClose={onClose}>
      <div className="mp-howto">
        <div className="mp-howto__stage">
          <div key={i} className="mp-howto__bubble">
            <Icon size={16} /> {step.title}
          </div>
          <Mascot mood={step.mood} size={140} title="" />
        </div>
        <p key={`t${i}`} className="mp-howto__text">{step.text}</p>
        <div className="mp-howto__dots" aria-hidden>
          {HOWTO.map((_, k) => (
            <i key={k} className={k === i ? "is-on" : ""} />
          ))}
        </div>
        <div className="mp-howto__actions">
          <Button variant="ghost" onClick={onClose}>
            Saltar
          </Button>
          <Button variant="primary" size="lg" icon={last ? <Dices size={18} /> : <ChevronRight size={18} />} onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? "¡A jugar!" : "Siguiente"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ casillas */

export function BoardTile({ index, tile, state, occupied, style }: { index: number; tile: Tile; state: MState; occupied: boolean; style: React.CSSProperties }) {
  const Icon = TILE_ICON[tile.kind];
  const color = tile.group !== undefined ? GROUP_COLORS[tile.group] : undefined;
  const label = tile.kind === "question" ? state.topics[tile.group!] : tile.name;
  return (
    <div data-tile={index} className={`mp-tile mp-tile--${tile.kind} ${occupied ? "is-occupied" : ""}`} style={{ ...style, ["--g" as string]: color }} title={label}>
      <span className="mp-tile__num">{index}</span>
      <Icon className="mp-tile__icon" strokeWidth={2.3} />
      <span className="mp-tile__name">{label}</span>
    </div>
  );
}

function PlayerRow({ player, pos, last, current, me }: { player: MPlayer; pos: number; last: number; current: boolean; me: boolean }) {
  return (
    <div className={`mp-player ${current ? "is-current" : ""}`} style={{ ["--c" as string]: player.color }}>
      <Character char={player.char} className="mp-mini" />
      <div className="mp-player__info">
        <strong>
          {player.name}
          {me && <span className="subtle"> (tú)</span>}
          {player.bot && <Bot size={13} className="mp-player__bot" />}
          {player.skip > 0 && <span className="mp-player__tag">pierde turno</span>}
        </strong>
        <span className="mp-player__bar">
          <i style={{ width: `${(pos / last) * 100}%` }} />
        </span>
      </div>
      <span className="mp-player__pos">
        {pos}/{last}
        <small>{player.correct}/{player.answered} ✓</small>
      </span>
    </div>
  );
}

/* --------------------------------------------------------------- modal */

function TurnModal({
  state,
  tiles,
  pack,
  canAct,
  dispatch,
  onPlayAgain,
  onExit,
  isHost,
  onHide,
  botReview
}: {
  state: MState;
  tiles: Tile[];
  pack: Pack;
  canAct: boolean;
  dispatch: (a: MIntent) => void;
  onPlayAgain: () => void;
  onExit: () => void;
  isHost: boolean;
  onHide?: () => void;
  botReview: { key: string; paused: boolean; onPause: () => void; onResume: () => void } | null;
}) {
  const p = state.pending;
  const lastIdx = tiles.length - 1;
  const me = state.players[state.current];
  const decided = (p.kind === "question" && p.chosen !== undefined) || (p.kind === "wheel" && p.slot !== undefined);
  const waitNote = !canAct && (
    <div className="mp__wait">
      <p className="subtle mp__waitnote">{me.bot ? `${me.name} está pensando…` : decided ? `Esperando a que ${me.name} continúe…` : `Le toca a ${me.name}. Tú ves lo mismo en tu pantalla.`}</p>
      {onHide && (
        <Button size="sm" variant="ghost" icon={<X size={16} />} onClick={onHide}>
          Ver el tablero
        </Button>
      )}
    </div>
  );
  const cont = (label = "Continuar") =>
    canAct && (
      <Button variant="primary" icon={<ChevronRight size={18} />} onClick={() => dispatch({ type: "continue" })}>
        {label}
      </Button>
    );

  if (p.kind === "question") {
    const q = pack.questions[p.qIndex];
    if (q.type !== "mcq") return null;
    const options = p.order.map((i) => q.options[i]);
    const correctShown = p.order.indexOf(q.answer);
    const tile = tiles[me.pos];
    const accent = p.purpose === "bonus" ? "#c9a400" : p.purpose === "second" ? "#3d8bd6" : tile.group !== undefined ? GROUP_COLORS[tile.group] : "var(--accent)";
    const tag = p.purpose === "bonus" ? "Pregunta de oro" : p.purpose === "second" ? "Segunda oportunidad" : `Casilla ${me.pos}`;
    const stakes =
      p.purpose === "tile"
        ? "Si aciertas te quedas aquí. Si fallas, giras la ruleta de complicaciones."
        : p.purpose === "bonus"
          ? `Si aciertas avanzas ${RULES.bonusAdvance} casillas. Si fallas no pasa nada.`
          : `Si aciertas te quedas. Si fallas, retrocedes ${RULES.secondChanceBack} casillas.`;
    const outcome =
      p.chosen === undefined
        ? ""
        : p.purpose === "tile"
          ? p.correct ? "Te quedas en tu casilla." : "Ahora toca girar la ruleta."
          : p.purpose === "bonus"
            ? p.correct ? `Avanzas ${RULES.bonusAdvance}.` : "Sigues donde estás."
            : p.correct ? "Te quedas en tu casilla." : `Retrocedes ${RULES.secondChanceBack}.`;
    return (
      <Modal accent={accent} onClose={onHide}>
        <div className="stack">
          <Head player={me} tag={`${tag} · ${q.topic}`} mood={p.chosen === undefined ? "neutral" : p.correct ? "happy" : "sad"} />
          <h3 className="mp__q">{q.prompt}</h3>
          {p.chosen === undefined && <p className="subtle">{stakes}</p>}
          {q.visual ? (
            <QuestionVisualView
              key={`${p.qIndex}-${state.current}-${p.purpose}`}
              visual={q.visual}
              seed={q.id}
              options={options}
              order={p.order}
              chosen={p.chosen ?? null}
              correct={p.chosen !== undefined ? correctShown : null}
              correctIndex={correctShown}
              onChoose={(i) => dispatch({ type: "answer", index: i })}
              disabled={!canAct}
            />
          ) : (
            <OptionList options={options} chosen={p.chosen ?? null} correct={p.chosen !== undefined ? correctShown : null} onChoose={(i) => dispatch({ type: "answer", index: i })} disabled={!canAct} />
          )}
          {p.chosen !== undefined && <Feedback ok={!!p.correct} text={q.explanation} extra={outcome} />}
          {p.chosen !== undefined && botReview ? (
            <div className="mp-review">
              {botReview.paused ? (
                <>
                  <span className="mp-review__note">
                    <BookOpen size={16} /> Pausado: analiza la pregunta con calma.
                  </span>
                  <Button variant="primary" icon={<Play size={18} />} onClick={botReview.onResume}>
                    Continuar partida
                  </Button>
                </>
              ) : (
                <>
                  <span className="mp-review__bar" aria-hidden>
                    <i key={botReview.key} style={{ animationDuration: `${BOT_REVIEW_MS}ms` }} />
                  </span>
                  <Button icon={<Pause size={18} />} onClick={botReview.onPause}>
                    Pausar para analizar
                  </Button>
                </>
              )}
            </div>
          ) : p.chosen !== undefined && canAct ? (
            cont(p.purpose === "tile" && !p.correct ? "Girar la ruleta" : "Continuar")
          ) : (
            waitNote
          )}
        </div>
      </Modal>
    );
  }

  if (p.kind === "wheel") return <WheelModal state={state} tiles={tiles} canAct={canAct} dispatch={dispatch} waitNote={waitNote} onHide={onHide} />;

  if (p.kind === "over") {
    const ranking = standings(state);
    const w = state.players.find((x) => x.id === p.winnerId) ?? ranking[0];
    return (
      <Modal accent="var(--warning)">
        <div className="stack mp__centered">
          <Character char={w.char} mood="happy" className="mp-winner" />
          <h2>
            <Trophy size={26} color="var(--warning)" /> {w.name} gana
          </h2>
          <p className="muted">{p.reason === "goal" ? `${CHARACTERS[w.char].full} llegó primero al Alta médica.` : `Llegó más lejos tras ${state.maxRounds} rondas.`}</p>
          <ol className="mp-rank">
            {[w, ...ranking.filter((x) => x.id !== w.id)].map((pl, i) => (
              <li key={pl.id}>
                <span className="mp-rank__pos">{i === 0 ? <Crown size={16} /> : i + 1}</span>
                <Character char={pl.char} className="mp-mini" />
                <strong>{pl.name}</strong>
                <span className="subtle">{pl.correct}/{pl.answered} aciertos</span>
                <span className="mp-rank__worth">{pl.pos === lastIdx ? "Alta" : `Casilla ${pl.pos}`}</span>
              </li>
            ))}
          </ol>
          <div className="row" style={{ justifyContent: "center" }}>
            {isHost && (
              <Button variant="primary" icon={<RotateCcw size={18} />} onClick={onPlayAgain}>
                Revancha
              </Button>
            )}
            <Button onClick={onExit}>Salir</Button>
          </div>
        </div>
      </Modal>
    );
  }
  return null;
}

/* ------------------------------------------------------------- ruleta */

const WHEEL_ICON: Record<import("./engine").WheelFx, typeof Sparkles> = {
  back: Undo2,
  skip: PauseCircle,
  refuge: ShieldCheck,
  diceBack: Dices,
  swapLast: ArrowLeftRight,
  second: RefreshCw,
  safe: Sparkles
};

function WheelModal({ state, tiles, canAct, dispatch, waitNote, onHide }: { state: MState; tiles: Tile[]; canAct: boolean; dispatch: (a: MIntent) => void; waitNote: React.ReactNode; onHide?: () => void }) {
  const wheel = activeWheel(state);
  const slice = 360 / wheel.length;
  const wheelBg = `conic-gradient(${wheel.map((w, i) => `${w.color} ${i * slice}deg ${(i + 1) * slice}deg`).join(",")})`;
  const p = state.pending as Extract<MState["pending"], { kind: "wheel" }>;
  const me = state.players[state.current];
  const [rot, setRot] = useState(0);
  const [done, setDone] = useState(false);
  const wheelRef = useRef(wheel);
  wheelRef.current = wheel;

  useEffect(() => {
    if (p.slot === undefined) {
      setDone(false);
      return;
    }
    const items = wheelRef.current;
    const deg = 360 / items.length;
    // el puntero está arriba: llevar el centro del gajo `slot` a 0°
    const target = 360 - (p.slot * deg + deg / 2);
    setRot((r) => Math.ceil(r / 360) * 360 + 360 * 4 + target);
    let alive = true;
    let d = 35;
    let t = 0;
    const tick = () => {
      if (!alive || t > WHEEL_MS - 300) return;
      sfx.tick();
      t += d;
      d *= 1.12;
      setTimeout(tick, d);
    };
    tick();
    const end = setTimeout(() => {
      setDone(true);
      const hit = items[p.slot!];
      if (hit) (hit.fx === "safe" || hit.fx === "second" ? sfx.ok : sfx.bad)();
    }, WHEEL_MS);
    return () => {
      alive = false;
      clearTimeout(end);
    };
  }, [p.slot, p.spin]);

  const w = p.slot !== undefined ? wheel[p.slot] : null;
  const ResultIcon = w ? WHEEL_ICON[w.fx] : null;
  const fromComplication = tiles[me.pos].kind === "complication";
  return (
    <Modal accent="#e07a1f" onClose={onHide}>
      <div className="stack mp__centered">
        <Head player={me} tag={fromComplication ? "Complicación" : "Ruleta de complicaciones"} mood={done && w ? (w.fx === "safe" ? "happy" : "sad") : "neutral"} />
        <div className="mp-wheel">
          <span className="mp-wheel__ptr" />
          <div className="mp-wheel__disc" style={{ ["--slice" as string]: `${slice}deg`, background: wheelBg, transform: `rotate(${rot}deg)`, transitionDuration: p.slot !== undefined ? `${WHEEL_MS}ms` : "0ms" }}>
            {wheel.map((x, i) => {
              const Icon = WHEEL_ICON[x.fx];
              const angle = i * slice + slice / 2;
              return (
                <b key={i} className={done && i === p.slot ? "is-hit" : ""} style={{ transform: `rotate(${angle - 90}deg)` }} data-flip={angle > 180 || undefined}>
                  <span>
                    <Icon size={14} strokeWidth={2.5} />
                    {x.short}
                  </span>
                </b>
              );
            })}
          </div>
          <span className="mp-wheel__hub" />
        </div>
        {p.slot === undefined ? (
          canAct ? (
            <Button variant="primary" size="lg" icon={<Disc3 size={20} />} onClick={() => dispatch({ type: "spin" })}>
              Girar la ruleta
            </Button>
          ) : (
            waitNote
          )
        ) : done && w && ResultIcon ? (
          <>
            <div className={`mp-wheel__result ${w.fx === "safe" || w.fx === "second" ? "is-good" : ""}`} style={{ ["--w" as string]: w.color }}>
              <div className="mp-wheel__actor">
                <Character char={me.char} mood={w.fx === "safe" || w.fx === "second" ? "happy" : "sad"} className="mp-mini" />
                <span className="mp-wheel__badge" style={{ background: w.color }}>
                  <ResultIcon size={14} />
                </span>
              </div>
              <div className="mp-wheel__copy">
                <strong>{w.label}</strong>
                <span>{w.fx === "diceBack" ? `Salió ${p.back}: retrocedes ${p.back} casillas.` : w.fx === "second" ? "Responde bien para quedarte en tu casilla." : w.fx === "safe" ? "Mantienes tu posición actual." : "Se aplica al continuar."}</span>
              </div>
            </div>
            {canAct ? (
              <Button variant="primary" icon={<ChevronRight size={18} />} onClick={() => dispatch({ type: "continue" })}>
                {w.fx === "second" ? "Ver la pregunta" : "Continuar"}
              </Button>
            ) : (
              waitNote
            )}
          </>
        ) : (
          <p className="subtle">Girando…</p>
        )}
      </div>
    </Modal>
  );
}

function Head({ player, tag, mood = "neutral" }: { player: MPlayer; tag: string; mood?: Mood }) {
  return (
    <div className="mp__mhead">
      <Character char={player.char} mood={mood} className="mp-avatar" />
      <div>
        <span className="eyebrow">{tag}</span>
        <p className="muted">Turno de {player.name}</p>
      </div>
    </div>
  );
}

function Feedback({ ok, text, extra }: { ok: boolean; text: string; extra?: string }) {
  return (
    <div className={`feedback ${ok ? "is-ok" : "is-bad"}`}>
      {ok ? <CheckCircle2 color="var(--success)" /> : <XCircle color="var(--danger)" />}
      <p>
        <strong>{ok ? "Correcto." : "Incorrecto."}</strong> {text} {extra && <strong>{extra}</strong>}
      </p>
    </div>
  );
}

