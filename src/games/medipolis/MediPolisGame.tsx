import { useCallback, useEffect, useRef, useState } from "react";
import { Ambulance, ArrowLeft, ArrowLeftRight, Bot, CheckCircle2, ChevronRight, CircleHelp, Crown, Dices, HelpCircle, Disc3, Flag, HeartPulse, PauseCircle, RefreshCw, RotateCcw, ShieldCheck, Sparkles, Star, TriangleAlert, Trophy, Undo2, Volume2, VolumeX, Wifi, XCircle } from "lucide-react";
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
import { activeWheel, actorId, botIntent, createState, gridFor, GROUP_COLORS, reduce, RULES, standings, tilesFor, type BoardSize, type MAction, type MIntent, type MPlayer, type MState, type QuestionDifficulty, type Reaction, type Tile, type TileKind } from "./engine";
import "./medipolis.css";

/* ---------------------------------------------------------- geometría */

function buildPath(grid: number): [row: number, col: number][] {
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
const STEP_MS = 320;
const DIE_MS = 1500;
const WHEEL_MS = 2200;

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

export default function MediPolisGame({ room, localPlayers, options, packId, onExit }: GameProps) {
  const pack: Pack = getPack(packId ?? "") ?? PACKS[0];
  const skill = typeof options?.botSkill === "number" ? options.botSkill : DEFAULT_SKILL;
  const rounds = typeof options?.rounds === "number" ? options.rounds : RULES.defaultRounds;

  const optSrc = room?.options ?? options;
  const boardSize = (optSrc?.boardSize === "small" || optSrc?.boardSize === "medium" || optSrc?.boardSize === "large" ? optSrc.boardSize : "large") as BoardSize;
  const difficulty = (optSrc?.difficulty === "easy" || optSrc?.difficulty === "medium" || optSrc?.difficulty === "hard" ? optSrc.difficulty : "hard") as QuestionDifficulty;

  const [state, setState] = useState<MState | null>(() => {
    if (room) return (room.lastState() as MState | undefined) ?? null;
    const chars = typeof options?.chars === "string" ? options.chars.split(",").map(Number) : [];
    const players = (localPlayers ?? []).map((pl, i) => ({ ...pl, char: Number.isFinite(chars[i]) ? chars[i] : undefined }));
    return createState({ seed: randomSeed(), pack, players, maxRounds: rounds, boardSize, difficulty });
  });
  const [muted, setMutedState] = useState(isMuted());
  // Pulsito explica el juego al entrar (si la partida recién empieza)
  const [help, setHelp] = useState(() => !room || !(room.lastState() as MState | undefined)?.die);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // --- sincronización con la sala (el anfitrión es la autoridad) --------------
  useEffect(() => {
    if (!room) return;
    const offState = room.onState((s) => setState(s as MState));
    const offAction = room.onAction((a) => {
      if (!room.isHost || !stateRef.current) return;
      const next = reduce(stateRef.current, a as MAction, pack);
      if (next !== stateRef.current) room.publishState(next);
    });
    if (room.isHost && !room.lastState()) {
      room.publishState(
        createState({
          seed: randomSeed(),
          pack,
          players: room.members.slice(0, 4).map((m) => ({ id: m.id, name: m.name, char: m.char })),
          maxRounds: rounds,
          boardSize,
          difficulty
        })
      );
    }
    return () => {
      offState();
      offAction();
    };
  }, [room, pack, rounds, boardSize, difficulty]);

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
  useEffect(() => {
    if (room || !state || animating || help) return;
    const intent = botIntent(state, pack, skill);
    if (!intent) return;
    const p = state.pending;
    const delay = p.kind === "roll" ? 800 : p.kind === "question" ? (p.chosen === undefined ? 1800 : 1700) : p.kind === "wheel" ? (p.slot === undefined ? 1100 : WHEEL_MS + 1200) : 1300;
    const t = setTimeout(() => {
      if (intent.type === "roll") sfx.roll();
      dispatch(intent, true);
    }, delay);
    return () => clearTimeout(t);
  }, [state, animating, room, pack, skill, dispatch, help]);

  const grid = state ? gridFor(state.boardSize) : 10;
  const path = buildPath(grid);
  const tiles = state ? tilesFor(state.boardSize) : tilesFor("large");
  const lastIdx = tiles.length - 1;

  // en pantallas angostas el tablero se desliza: sigue a la ficha del turno
  const followPos = state ? (shown[state.current] ?? state.players[state.current].pos) : 0;
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || box.scrollWidth <= box.clientWidth + 4) return;
    const [, c] = path[followPos] ?? [1, 1];
    const x = ((c - 0.5) / grid) * box.scrollWidth - box.clientWidth / 2;
    box.scrollTo({ left: Math.max(0, x), behavior: "smooth" });
  }, [followPos, state?.current, grid, path]);

  // --- efectos de sonido -----------------------------------------------------
  const pendingKey = state ? `${state.pending.kind}-${"chosen" in state.pending ? state.pending.chosen : ""}-${state.current}` : "";
  useEffect(() => {
    if (!state) return;
    const p = state.pending;
    if (p.kind === "question" && p.chosen !== undefined) (p.correct ? sfx.ok : sfx.bad)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey]);
  const over = state?.pending.kind === "over";
  useEffect(() => {
    if (over && !animating) sfx.win();
  }, [over, animating]);

  if (!state) {
    return (
      <div className="container mp-wait">
        <p className="muted">Esperando a que el anfitrión inicie la partida</p>
      </div>
    );
  }

  const current = state.players[state.current];
  const canAct = room ? current.id === room.me.id : !current.bot;
  const p = state.pending;
  const showModal = modalReady;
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
      difficulty: state.difficulty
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
        <div className="mp-scroll" ref={scrollRef}>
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

          <div className="mp-tray">
            <div className="mp-tray__turn" style={{ ["--c" as string]: current.color }}>
              <Character char={current.char} className="mp-mini" />
              <span>
                Turno de <strong>{current.name}</strong>
              </span>
            </div>
            <button className={`mp-tray__die ${rolling ? "is-rolling" : ""}`} onClick={roll} disabled={!canRoll} aria-label="Tirar los dados">
              <Die value={state.die?.d1 ?? 6} nonce={state.die?.nonce ?? 0} />
              <Die value={state.die?.d2 ?? 6} nonce={state.die?.nonce ?? 0} />
            </button>
            <Button variant="primary" size="lg" icon={current.bot ? <Bot size={20} /> : <Dices size={20} />} disabled={!canRoll} onClick={roll}>
              {current.bot ? `${current.name} está jugando` : canAct ? "Tirar los dados" : `Esperando a ${current.name}`}
            </Button>
            <div className={`mp-tray__event log--${lastEvent.tone}`}>
              <Mascot mood={narratorMood(lastEvent.tone, rolling)} size={34} title="" />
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
      {showModal && !help && <TurnModal state={state} tiles={tiles} pack={pack} canAct={canAct} dispatch={dispatch} onPlayAgain={playAgain} onExit={onExit} isHost={!room || room.isHost} />}
    </div>
  );
}

const narratorMood = (tone: string, rolling: boolean): MascotMood => (rolling ? "run" : tone === "good" || tone === "gold" ? "happy" : tone === "bad" ? "think" : "idle");

/* ------------------------------------------------- Pulsito explica el juego */

const HOWTO: { mood: MascotMood; title: string; text: string; icon: typeof Flag }[] = [
  { mood: "wave", title: "¡Hola! Soy Pulsito", text: "Vamos a correr por el hospital. Gana quien llegue primero al Alta médica.", icon: HeartPulse },
  { mood: "run", title: "Tira los dados", text: "Avanza según los dos dados y responde la pregunta de la casilla donde caes.", icon: Dices },
  { mood: "happy", title: "¿Acertaste? Te quedas", text: "Si fallas, giras la ruleta: puedes retroceder, perder un turno… o salvarte.", icon: Disc3 },
  { mood: "think", title: "Casillas especiales", text: "Estrella: avanzas 2 si aciertas. Ambulancia: avanzas 3. Alerta: giras la ruleta. Escudo: zona segura.", icon: Star }
];

function HowTo({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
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

function BoardTile({ index, tile, state, occupied, style }: { index: number; tile: Tile; state: MState; occupied: boolean; style: React.CSSProperties }) {
  const Icon = TILE_ICON[tile.kind];
  const color = tile.group !== undefined ? GROUP_COLORS[tile.group] : undefined;
  const label = tile.kind === "question" ? state.topics[tile.group!] : tile.name;
  return (
    <div className={`mp-tile mp-tile--${tile.kind} ${occupied ? "is-occupied" : ""}`} style={{ ...style, ["--g" as string]: color }} title={label}>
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
  isHost
}: {
  state: MState;
  tiles: Tile[];
  pack: Pack;
  canAct: boolean;
  dispatch: (a: MIntent) => void;
  onPlayAgain: () => void;
  onExit: () => void;
  isHost: boolean;
}) {
  const p = state.pending;
  const lastIdx = tiles.length - 1;
  const me = state.players[state.current];
  const waitNote = !canAct && <p className="subtle mp__waitnote">{me.bot ? `${me.name} está pensando…` : `Le toca a ${me.name}. Tú ves lo mismo en tu pantalla.`}</p>;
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
      <Modal accent={accent}>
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
          {p.chosen !== undefined ? cont(p.purpose === "tile" && !p.correct ? "Girar la ruleta" : "Continuar") : waitNote}
        </div>
      </Modal>
    );
  }

  if (p.kind === "wheel") return <WheelModal state={state} tiles={tiles} canAct={canAct} dispatch={dispatch} waitNote={waitNote} />;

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

function WheelModal({ state, tiles, canAct, dispatch, waitNote }: { state: MState; tiles: Tile[]; canAct: boolean; dispatch: (a: MIntent) => void; waitNote: React.ReactNode }) {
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
    <Modal accent="#e07a1f">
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

