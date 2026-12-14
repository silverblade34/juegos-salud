import { useCallback, useEffect, useRef, useState } from "react";
import { Ambulance, ArrowLeft, BookOpen, Bot, CheckCircle2, ChevronRight, ClipboardList, Coins, Crown, Dices, Flag, Presentation, Receipt, RotateCcw, Siren, Trophy, Volume2, VolumeX, Wifi, XCircle } from "lucide-react";
import type { GameProps } from "@/core/games/types";
import { getPack, PACKS } from "@/core/content/packs";
import type { Pack } from "@/core/content/schema";
import { randomSeed } from "@/core/rng";
import { isMuted, setMuted, sfx } from "@/core/audio/sfx";
import { Button } from "@/ui/Button";
import { Modal } from "@/ui/Modal";
import { OptionList } from "@/ui/OptionList";
import { Die } from "./Die";
import {
  actorId,
  baseRentOf,
  botIntent,
  BOARD_SIZE,
  CARDS,
  createState,
  GROUPS,
  netWorth,
  priceOf,
  reduce,
  rentOf,
  RULES,
  standings,
  TILES,
  upgradeCostOf,
  type MAction,
  type MIntent,
  type MPlayer,
  type MState,
  type TileKind
} from "./engine";
import "./medipolis.css";

/* ---------------------------------------------------------- geometría */

/** Recorrido del anillo de 7×7: empieza abajo a la izquierda y sube */
const PATH: [row: number, col: number][] = [];
for (let r = 7; r >= 1; r--) PATH.push([r, 1]);
for (let c = 2; c <= 7; c++) PATH.push([1, c]);
for (let r = 2; r <= 7; r++) PATH.push([r, 7]);
for (let c = 6; c >= 2; c--) PATH.push([7, c]);

const TILE_ICON: Record<Exclude<TileKind, "prop">, typeof Flag> = {
  start: Flag,
  card: ClipboardList,
  tax: Receipt,
  guard: Siren,
  library: BookOpen,
  toGuard: Ambulance,
  congress: Presentation
};

const DEFAULT_SKILL = 0.65;

const initial = (name: string) => name.trim().charAt(0).toUpperCase() || "?";

function Token({ player, className = "" }: { player: Pick<MPlayer, "name" | "color" | "bot">; className?: string }) {
  return (
    <span className={`mp-token ${className}`} style={{ ["--c" as string]: player.color }}>
      {player.bot ? <Bot size={14} /> : initial(player.name)}
    </span>
  );
}

/** Mueve las fichas casilla por casilla hasta la posición real (por el camino más corto) */
function useAnimatedPositions(state: MState | null) {
  const [shown, setShown] = useState<number[]>([]);
  const target = state?.players.map((p) => p.pos) ?? [];
  const key = target.join(",");
  useEffect(() => {
    if (!state) return;
    const id = window.setInterval(() => {
      setShown((prev) => {
        let moved = false;
        const next = target.map((t, i) => {
          const v = prev[i] ?? t;
          if (v === t) return v;
          moved = true;
          const fwd = (t - v + BOARD_SIZE) % BOARD_SIZE;
          return (v + (fwd <= BOARD_SIZE / 2 ? 1 : -1) + BOARD_SIZE) % BOARD_SIZE;
        });
        if (moved) sfx.hop();
        else clearInterval(id);
        return next;
      });
    }, 210);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return shown.length === target.length ? shown : target;
}

/* ================================================================ juego */

export default function MediPolisGame({ room, localPlayers, options, packId, onExit }: GameProps) {
  const pack: Pack = getPack(packId ?? "") ?? PACKS[0];
  const skill = typeof options?.botSkill === "number" ? options.botSkill : DEFAULT_SKILL;
  const rounds = typeof options?.rounds === "number" ? options.rounds : RULES.defaultRounds;

  const [state, setState] = useState<MState | null>(() => {
    if (room) return (room.lastState() as MState | undefined) ?? null;
    return createState({ seed: randomSeed(), pack, players: localPlayers ?? [], maxRounds: rounds });
  });
  const [muted, setMutedState] = useState(isMuted());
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
      room.publishState(createState({ seed: randomSeed(), pack, players: room.members.slice(0, 4).map((m) => ({ id: m.id, name: m.name })), maxRounds: rounds }));
    }
    return () => {
      offState();
      offAction();
    };
  }, [room, pack, rounds]);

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

  const shown = useAnimatedPositions(state);
  const animating = state ? shown.some((v, i) => v !== state.players[i].pos) : false;

  // --- bots (solo en este dispositivo) ----------------------------------------
  useEffect(() => {
    if (room || !state || animating) return;
    const intent = botIntent(state, pack, skill);
    if (!intent) return;
    const p = state.pending;
    const delay = p.kind === "roll" ? 700 : p.kind === "question" ? (p.chosen === undefined ? 1700 : 1500) : 1300;
    const t = setTimeout(() => {
      if (intent.type === "roll") sfx.roll();
      dispatch(intent, true);
    }, delay);
    return () => clearTimeout(t);
  }, [state, animating, room, pack, skill, dispatch]);

  // --- efectos de sonido -----------------------------------------------------
  const pendingKey = state ? `${state.pending.kind}-${"chosen" in state.pending ? state.pending.chosen : ""}-${state.current}` : "";
  useEffect(() => {
    if (!state) return;
    const p = state.pending;
    if (p.kind === "question" && p.chosen !== undefined) (p.correct ? sfx.ok : sfx.bad)();
    if (p.kind === "over") sfx.win();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingKey]);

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
  const showModal = !animating && p.kind !== "roll";
  const lastEvent = state.log[0];

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  const playAgain = () => {
    const fresh = createState({ seed: randomSeed(), pack, players: state.players.map((pl) => ({ id: pl.id, name: pl.name, bot: pl.bot })), maxRounds: state.maxRounds });
    if (room) room.isHost && room.publishState(fresh);
    else setState(fresh);
  };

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
        <Button variant="ghost" size="sm" iconOnly icon={muted ? <VolumeX size={18} /> : <Volume2 size={18} />} onClick={toggleMute} aria-label="Sonido" />
      </header>

      <main className="mp__layout container">
        <div className="mp__board">
          {PATH.map(([r, c], i) => (
            <BoardTile key={i} index={i} state={state} occupied={shown.includes(i)} style={{ gridRow: r, gridColumn: c }} />
          ))}

          <div className="mp__center">
            <div className="mp__brand">
              <span className="eyebrow">Construye tu red hospitalaria</span>
              <h2>MediPolis</h2>
            </div>
            <div className="mp__dice">
              <Die value={state.dice?.a ?? 3} nonce={state.dice?.nonce ?? 0} />
              <Die value={state.dice?.b ?? 4} nonce={state.dice?.nonce ?? 0} />
            </div>
            <div className="mp__turn">
              <Token player={current} />
              <div>
                <span className="subtle">Turno de</span>
                <strong>{current.name}</strong>
              </div>
            </div>
            <Button
              variant="primary"
              size="lg"
              icon={current.bot ? <Bot size={20} /> : <Dices size={20} />}
              disabled={!canAct || p.kind !== "roll" || animating}
              onClick={() => {
                sfx.roll();
                dispatch({ type: "roll" });
              }}
            >
              {current.bot ? `${current.name} está jugando` : canAct ? "Tirar dados" : `Esperando a ${current.name}`}
            </Button>
            {lastEvent && <p className={`mp__event log--${lastEvent.tone}`}>{lastEvent.text}</p>}
          </div>

          <div className="mp__pawns" aria-hidden>
            {state.players.map((pl, i) => {
              if (pl.out) return null;
              const pos = shown[i] ?? pl.pos;
              const [r, c] = PATH[pos];
              const same = state.players.map((_, j) => j).filter((j) => !state.players[j].out && (shown[j] ?? state.players[j].pos) === pos);
              const k = same.indexOf(i);
              const off = same.length > 1 ? (k - (same.length - 1) / 2) * 14 : 0;
              return (
                <div key={pl.id} className={`mp-pawn ${i === state.current ? "is-current" : ""}`} style={{ left: `calc(${((c - 0.5) / 7) * 100}% + ${off}px)`, top: `calc(${((r - 0.5) / 7) * 100}% + ${off / 2}px)` }}>
                  <Token player={pl} />
                </div>
              );
            })}
          </div>
        </div>

        <aside className="mp__side">
          <section className="panel panel--pad stack">
            <h3>Jugadores</h3>
            {state.players.map((pl, i) => (
              <PlayerRow key={pl.id} state={state} player={pl} current={i === state.current} me={room?.me.id === pl.id} />
            ))}
          </section>
          <section className="panel panel--pad stack">
            <h3>Alas del hospital</h3>
            <p className="subtle mp__hint">Cada ala pregunta sobre un tema del pack. Completa un ala para duplicar el alquiler y poder equiparla.</p>
            <ul className="mp-wings">
              {GROUPS.map((g, gi) => (
                <li key={gi} style={{ ["--g" as string]: g.color }}>
                  <span className="mp-wings__dot" />
                  <strong>{g.wing}</strong>
                  <span className="subtle">{state.topics[gi]}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel panel--pad stack mp__log">
            <h3>Historial</h3>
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

      {showModal && <TurnModal state={state} pack={pack} canAct={canAct} dispatch={dispatch} onPlayAgain={playAgain} onExit={onExit} isHost={!room || room.isHost} />}
    </div>
  );
}

/* ------------------------------------------------------------ casillas */

function BoardTile({ index, state, occupied, style }: { index: number; state: MState; occupied: boolean; style: React.CSSProperties }) {
  const t = TILES[index];
  if (t.kind !== "prop") {
    const Icon = TILE_ICON[t.kind];
    return (
      <div className={`mp-tile mp-tile--${t.kind} ${occupied ? "is-occupied" : ""}`} style={style}>
        <Icon size={18} strokeWidth={2.2} />
        <span className="mp-tile__name">{t.name}</span>
      </div>
    );
  }
  const g = GROUPS[t.group!];
  const o = state.owned[index];
  const owner = o ? state.players.find((p) => p.id === o.owner) : undefined;
  return (
    <div className={`mp-tile mp-tile--prop ${occupied ? "is-occupied" : ""} ${owner ? "is-owned" : ""}`} style={{ ...style, ["--g" as string]: g.color, ["--o" as string]: owner?.color ?? "transparent" }} title={`${t.name} · ${g.wing} · ${state.topics[t.group!]}`}>
      <span className="mp-tile__band" />
      <span className="mp-tile__name">{t.name}</span>
      {owner ? (
        <span className="mp-tile__owner">
          {initial(owner.name)}
          {o!.level > 0 && <i>{"★".repeat(o!.level)}</i>}
        </span>
      ) : (
        <span className="mp-tile__price">
          <Coins size={10} /> {priceOf(index)}
        </span>
      )}
    </div>
  );
}

function PlayerRow({ state, player, current, me }: { state: MState; player: MPlayer; current: boolean; me: boolean }) {
  const props = Object.entries(state.owned).filter(([, o]) => o.owner === player.id);
  return (
    <div className={`mp-player ${current ? "is-current" : ""} ${player.out ? "is-out" : ""}`}>
      <Token player={player} />
      <div className="mp-player__info">
        <strong>
          {player.name}
          {me && <span className="subtle"> (tú)</span>}
          {player.guard > 0 && <span className="mp-player__tag">de guardia</span>}
          {player.out && <span className="mp-player__tag">en bancarrota</span>}
        </strong>
        <span className="subtle">
          {props.length} {props.length === 1 ? "servicio" : "servicios"} · {player.correct}/{player.answered} aciertos
        </span>
        <div className="mp-player__props">
          {props.map(([t]) => (
            <i key={t} style={{ background: GROUPS[TILES[+t].group!].color }} title={TILES[+t].name} />
          ))}
        </div>
      </div>
      <span className="mp-player__cash">
        <Coins size={13} /> {player.cash}
      </span>
    </div>
  );
}

/* --------------------------------------------------------------- modal */

function TurnModal({
  state,
  pack,
  canAct,
  dispatch,
  onPlayAgain,
  onExit,
  isHost
}: {
  state: MState;
  pack: Pack;
  canAct: boolean;
  dispatch: (a: MIntent) => void;
  onPlayAgain: () => void;
  onExit: () => void;
  isHost: boolean;
}) {
  const p = state.pending;
  const me = state.players[state.current];
  const waitNote = !canAct && <p className="subtle mp__waitnote">{me.bot ? `${me.name} está pensando…` : `Le toca a ${me.name}. Tú ves lo mismo en tu pantalla.`}</p>;
  const cont = (label = "Continuar") =>
    canAct && (
      <Button variant="primary" icon={<ChevronRight size={18} />} onClick={() => dispatch({ type: "continue" })}>
        {label}
      </Button>
    );

  if (p.kind === "buy" || p.kind === "upgrade") {
    const t = TILES[p.tile];
    const g = GROUPS[t.group!];
    const buy = p.kind === "buy";
    const cost = buy ? priceOf(p.tile) : upgradeCostOf(p.tile);
    const level = state.owned[p.tile]?.level ?? 0;
    return (
      <Modal accent={g.color}>
        <div className="stack">
          <Head player={me} tag={`${g.wing} · ${state.topics[t.group!]}`} />
          <div className="mp-deed" style={{ ["--g" as string]: g.color }}>
            <span className="mp-deed__band">{t.name}</span>
            <dl>
              <div><dt>{buy ? "Precio" : `Equipar a nivel ${level + 1}`}</dt><dd>{cost}</dd></div>
              <div><dt>Alquiler actual</dt><dd>{buy ? baseRentOf(p.tile) : rentOf(state, p.tile)}</dd></div>
              <div><dt>Tu saldo</dt><dd>{me.cash}</dd></div>
            </dl>
          </div>
          <p className="muted">
            {buy
              ? `Para comprar ${t.name} responde bien una pregunta de ${state.topics[t.group!]}.`
              : `Tienes toda el ala de ${g.wing}. Responde bien para equipar ${t.name} y subir su alquiler.`}
          </p>
          {canAct ? (
            <div className="row">
              <Button variant="primary" icon={<Coins size={18} />} onClick={() => dispatch({ type: "accept" })}>
                {buy ? `Comprar por ${cost}` : `Equipar por ${cost}`}
              </Button>
              <Button variant="ghost" onClick={() => dispatch({ type: "decline" })}>
                Pasar
              </Button>
            </div>
          ) : (
            waitNote
          )}
        </div>
      </Modal>
    );
  }

  if (p.kind === "question") {
    const q = pack.questions[p.qIndex];
    if (q.type !== "mcq") return null;
    const options = p.order.map((i) => q.options[i]);
    const correctShown = p.order.indexOf(q.answer);
    const t = p.tile !== undefined ? TILES[p.tile] : null;
    const owner = p.tile !== undefined ? state.players.find((x) => x.id === state.owned[p.tile!]?.owner) : undefined;
    const rent = p.tile !== undefined ? rentOf(state, p.tile) : 0;
    const tag =
      p.purpose === "buy" ? `Comprar ${t?.name}` : p.purpose === "upgrade" ? `Equipar ${t?.name}` : p.purpose === "rent" ? `Servicio de ${owner?.name}` : `Pregunta bonus · +${p.reward}`;
    const stakes =
      p.purpose === "rent" ? `Si aciertas pagas ${Math.ceil(rent / 2)} en vez de ${rent}.` : p.purpose === "bonus" ? `Si aciertas cobras ${p.reward}.` : p.purpose === "buy" ? `Si aciertas compras por ${priceOf(p.tile!)}.` : `Si aciertas equipas por ${upgradeCostOf(p.tile!)}.`;
    const outcome =
      p.chosen === undefined
        ? ""
        : p.purpose === "rent"
          ? `Pagas ${p.correct ? Math.ceil(rent / 2) : rent} a ${owner?.name}.`
          : p.purpose === "bonus"
            ? p.correct ? `Cobras ${p.reward}.` : ""
            : p.correct ? (p.purpose === "buy" ? `${t?.name} es tuyo.` : `${t?.name} sube de nivel.`) : "Esta vez no.";
    return (
      <Modal accent={t ? GROUPS[t.group!].color : "var(--warning)"}>
        <div className="stack">
          <Head player={me} tag={`${tag} · ${q.topic}`} />
          <h3 className="mp__q">{q.prompt}</h3>
          {p.chosen === undefined && <p className="subtle">{stakes}</p>}
          <OptionList options={options} chosen={p.chosen ?? null} correct={p.chosen !== undefined ? correctShown : null} onChoose={(i) => dispatch({ type: "answer", index: i })} disabled={!canAct} />
          {p.chosen !== undefined && <Feedback ok={!!p.correct} text={q.explanation} extra={outcome} />}
          {p.chosen !== undefined ? cont() : waitNote}
        </div>
      </Modal>
    );
  }

  if (p.kind === "card") {
    const c = CARDS[p.card];
    return (
      <Modal accent="var(--accent)">
        <div className="stack mp__centered">
          <Head player={me} tag="Caso clínico" />
          <div className="mp-card">
            <ClipboardList size={26} />
            <p>{c.text}</p>
          </div>
          {cont(c.fx === "quiz" ? "Ver la pregunta" : "Continuar")}
          {waitNote}
        </div>
      </Modal>
    );
  }

  if (p.kind === "over") {
    const ranking = standings(state);
    const w = ranking[0];
    return (
      <Modal accent="var(--warning)">
        <div className="stack mp__centered">
          <Trophy size={40} color="var(--warning)" />
          <h2>{w.name} gana</h2>
          <p className="muted">{p.reason === "bankrupt" ? "Es el último en pie." : `Mayor patrimonio tras ${state.maxRounds} rondas.`}</p>
          <ol className="mp-rank">
            {ranking.map((pl, i) => (
              <li key={pl.id} className={pl.out ? "is-out" : ""}>
                <span className="mp-rank__pos">{i === 0 ? <Crown size={16} /> : i + 1}</span>
                <Token player={pl} />
                <strong>{pl.name}</strong>
                <span className="subtle">{pl.correct}/{pl.answered} aciertos</span>
                <span className="mp-rank__worth">{pl.out ? "Bancarrota" : netWorth(state, pl)}</span>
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

function Head({ player, tag }: { player: MPlayer; tag: string }) {
  return (
    <div className="mp__mhead">
      <Token player={player} className="mp-token--lg" />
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
