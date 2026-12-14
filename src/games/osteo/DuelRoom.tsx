import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronRight, Clock, LogOut, RotateCcw, Swords, Timer, Trophy, WifiOff, XCircle } from "lucide-react";
import type { RoomSession } from "@/core/rooms/types";
import { Rng, randomSeed } from "@/core/rng";
import { sfx } from "@/core/audio/sfx";
import { Button } from "@/ui/Button";
import { getBone, type V3 } from "./bones";
import { CARD_BY_ID, buildPractice, cardPool, landmarkOf, skullPartOf, type DeckFilter } from "./deck";
import { Coach, Dock, RoundCard, RoundStage, isTapCard, judgeAnswer, makeRound, type Round } from "./play";
import {
  DUEL_TURNS,
  REVEAL_MS,
  TURN_MS,
  createDuel,
  duelReduce,
  duelScores,
  duelTick,
  duelWinner,
  fmtSecs,
  type DuelAction,
  type DuelRound,
  type DuelState
} from "./duel";
import { SETUP_KEY, loadJson } from "./storage";

/** El anfitrión arma el duelo con su propia configuración (carrera, región, nivel) */
function newDuel(room: RoomSession): DuelState {
  const setup = loadJson<DeckFilter>(SETUP_KEY, { career: null, region: null, level: 0 });
  let pool = cardPool(setup).filter((c) => c.kind !== "tap" || c.level <= 2);
  if (pool.length < 4) pool = cardPool({ career: null, region: null, level: 0 });
  const rng = new Rng(randomSeed());
  const cards = buildPractice(pool, {}, DUEL_TURNS * 2, rng);
  const rounds = cards.slice(0, Math.floor(cards.length / 2) * 2).map((c) => {
    const r = makeRound(c, rng);
    return { cardId: c.id, mirror: r.mirror, options: r.options, answer: r.answer };
  });
  const players = room.members.slice(0, 2).map((m) => ({ id: m.id, name: m.name }));
  return createDuel(crypto.randomUUID(), players, rounds, Date.now());
}

const toRound = (r: DuelRound): Round => ({ card: CARD_BY_ID.get(r.cardId)!, mirror: r.mirror, options: r.options, answer: r.answer, seed: 0 });
const judge = (r: DuelRound, ans: Parameters<typeof judgeAnswer>[1]) => judgeAnswer(toRound(r), ans);

export default function DuelRoom({ room, onExit }: { room: RoomSession; onExit: () => void }) {
  const [state, setState] = useState<DuelState | null>(() => (room.lastState() as DuelState | undefined) ?? null);
  const ref = useRef(state);
  ref.current = state;

  // el anfitrión es la autoridad: aplica acciones, vence turnos y publica
  useEffect(() => {
    const apply = (a: DuelAction) => {
      const cur = ref.current;
      if (!room.isHost || !cur) return;
      const next = duelReduce(cur, a, judge, Date.now());
      if (next !== cur) room.publishState(next);
    };
    const offState = room.onState((s) => setState(s as DuelState));
    const offAction = room.onAction((a, from) => {
      const act = a as DuelAction;
      apply(act.type === "answer" ? { ...act, by: from } : act);
    });
    const last = room.lastState() as DuelState | undefined;
    if (room.isHost && (!last || last.phase === "done")) room.publishState(newDuel(room));
    const tick = setInterval(() => {
      if (!room.isHost || !ref.current) return;
      const a = duelTick(ref.current, Date.now());
      if (a) apply(a);
    }, 500);
    return () => {
      offState();
      offAction();
      clearInterval(tick);
    };
  }, [room]);

  // precargar todos los huesos del duelo
  const duelId = state?.id;
  useEffect(() => {
    if (!state) return;
    const files = [...new Set(state.rounds.map((r) => getBone(CARD_BY_ID.get(r.cardId)!.boneId)!.file))];
    import("./BoneViewer").then((m) => files.forEach((f) => m.preloadBone(f)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duelId]);

  if (!state) {
    return (
      <div className="container osteo-summary">
        <p className="muted">Esperando a que el anfitrión prepare el duelo</p>
      </div>
    );
  }
  if (state.phase === "done") return <DuelSummary state={state} room={room} onExit={onExit} />;
  return <DuelTurn key={`${state.id}-${state.turn}`} state={state} room={room} onExit={onExit} />;
}

/* ------------------------------------------------------------------ turno */

function DuelTurn({ state, room, onExit }: { state: DuelState; room: RoomSession; onExit: () => void }) {
  const dr = state.rounds[state.turn];
  const round = useMemo(() => toRound(dr), [dr]);
  const mine = state.players[dr.player]?.id === room.me.id;
  const playerName = state.players[dr.player]?.name ?? "Jugador";
  const other = state.players.find((p) => p.id !== room.me.id);
  const result = state.phase === "reveal" ? state.results[state.turn] : undefined;
  const answered = result ? result.correct : null;

  // el reloj de cada turno corre en el dispositivo que lo muestra
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [chosen, setChosen] = useState<number | null>(null);
  const [myTap, setMyTap] = useState<{ pos: V3; mesh: string } | null>(null);
  const [sent, setSent] = useState(false);
  const [revealAt, setRevealAt] = useState<number | null>(null);
  const [coach, setCoach] = useState(true);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  const left = Math.max(0, TURN_MS - (now - startedAt));

  // se acabó el tiempo en el dispositivo del jugador en turno
  useEffect(() => {
    if (mine && !sent && state.phase === "turn" && left <= 0) {
      setSent(true);
      room.sendAction({ type: "timeout", turn: state.turn } satisfies DuelAction);
    }
  }, [mine, sent, left, state.phase, state.turn, room]);

  useEffect(() => {
    if (!result) return;
    setRevealAt(Date.now());
    if (mine) (result.correct ? sfx.ok : sfx.bad)();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!result]);

  const answer = (ans: { choice?: number; tap?: { pos: V3; mesh: string } }) => {
    if (!mine || sent || state.phase !== "turn") return;
    setSent(true);
    room.sendAction({ type: "answer", by: room.me.id, turn: state.turn, ms: Date.now() - startedAt, ...ans } satisfies DuelAction);
  };

  const onChoose = (i: number) => {
    setChosen(i);
    answer({ choice: i });
  };
  const onTap = (pos: V3, mesh: string) => {
    setMyTap({ pos, mesh });
    answer({ tap: { pos, mesh } });
  };

  const scores = duelScores(state);
  const last = state.turn + 1 >= state.rounds.length;
  const nextPlayer = state.players[state.rounds[state.turn + 1]?.player ?? 0];
  const autoIn = revealAt ? Math.max(0, Math.ceil((REVEAL_MS - (now - revealAt)) / 1000)) : null;
  const tapShown = result?.tap ?? myTap;
  const online = (id: string) => room.members.find((m) => m.id === id)?.online !== false;
  const urgent = left < 8000;

  return (
    <div className="osteo">
      <RoundStage round={round} answered={answered} tap={tapShown} viewKey={`${state.turn}-${answered}`} onTap={mine && !sent ? onTap : undefined} />

      <header className="mic__top osteo-duel__top">
        <button className="mic__iconbtn" onClick={onExit} aria-label="Salir del duelo">
          <LogOut size={18} />
        </button>
        <div className="osteo__duel">
          {scores.map((s) => {
            const p = state.players[s.player];
            return (
              <span key={s.player} className={dr.player === s.player ? "is-turn" : ""}>
                {!online(p.id) && <WifiOff size={12} aria-label="Desconectado" />}
                {p.id === room.me.id ? "Tú" : p.name.slice(0, 10)} <b>{s.correct}</b>
                <small>{fmtSecs(s.ms)}</small>
              </span>
            );
          })}
        </div>
        <span className="osteo__count">
          {state.turn + 1}/{state.rounds.length}
        </span>
      </header>

      {state.phase === "turn" && (
        <div className={`osteo-timer ${urgent ? "is-urgent" : ""}`} role="timer" aria-label={`${Math.ceil(left / 1000)} segundos`}>
          <span style={{ transform: `scaleX(${left / TURN_MS})` }} />
        </div>
      )}

      {mine && coach && isTapCard(round.card) && state.phase === "turn" && <Coach onClose={() => setCoach(false)} />}

      <Dock>
        <div className={`osteo-duel__turn ${mine ? "is-mine" : ""}`}>
          {state.phase === "turn" ? (
            <>
              <Timer size={16} />
              <strong>{mine ? "Tu turno" : `Turno de ${playerName}`}</strong>
              <span className={`osteo-duel__secs ${urgent ? "is-urgent" : ""}`}>{Math.ceil(left / 1000)} s</span>
            </>
          ) : (
            <>
              <Clock size={16} />
              <strong>{mine ? "Tu respuesta" : `Respuesta de ${playerName}`}</strong>
              <span className="osteo-duel__secs">{result?.timedOut ? "sin tiempo" : fmtSecs(result?.ms ?? 0)}</span>
            </>
          )}
        </div>
        <RoundCard
          round={round}
          answered={answered}
          chosen={chosen}
          onChoose={onChoose}
          canAnswer={mine && !sent}
          waiting={
            <p className="osteo-duel__wait">
              {mine ? "Enviando respuesta" : `${playerName} está respondiendo. Mira el hueso: la siguiente es tuya.`}
            </p>
          }
          extra={result?.timedOut ? <p className="subtle">Se acabó el tiempo.</p> : null}
          action={
            <Button variant="primary" onClick={() => room.sendAction({ type: "next", turn: state.turn } satisfies DuelAction)} icon={<ChevronRight size={18} />}>
              {last ? "Ver resultado" : nextPlayer?.id === room.me.id ? "Mi turno" : `Turno de ${nextPlayer?.name ?? other?.name ?? "rival"}`}
              {autoIn !== null && <small className="osteo-duel__auto"> · {autoIn} s</small>}
            </Button>
          }
        />
      </Dock>
    </div>
  );
}

/* --------------------------------------------------------------- resultado */

function DuelSummary({ state, room, onExit }: { state: DuelState; room: RoomSession; onExit: () => void }) {
  const scores = duelScores(state);
  const w = duelWinner(state);
  const tieOnHits = scores.length === 2 && scores[0].correct === scores[1].correct;
  const meWon = w >= 0 && state.players[w].id === room.me.id;
  useEffect(() => {
    sfx.win();
  }, []);

  return (
    <div className="container osteo-summary">
      <div className="panel panel--pad stack" style={{ ["--gap" as string]: "18px" }}>
        <div className="row">
          <Trophy size={28} color="var(--warning)" />
          <div>
            <h2>{w < 0 ? "Empate perfecto" : meWon ? "Ganaste el duelo" : `Gana ${state.players[w].name}`}</h2>
            <p className="muted">{w < 0 ? "Mismos aciertos y mismo tiempo." : tieOnHits ? "Empataron en aciertos; decidió el tiempo total." : "Gana quien acierta más; el tiempo desempata."}</p>
          </div>
        </div>

        <div className="osteo-duel__table" role="table">
          <div role="row" className="is-head">
            <span role="columnheader">Jugador</span>
            <span role="columnheader">Aciertos</span>
            <span role="columnheader">Tiempo total</span>
          </div>
          {scores.map((s) => (
            <div role="row" key={s.player} className={s.player === w ? "is-winner" : ""}>
              <span role="cell">
                {s.player === w && <Trophy size={14} />} {s.name}
                {state.players[s.player].id === room.me.id && <small className="subtle"> (tú)</small>}
              </span>
              <span role="cell">
                <b>{s.correct}</b>/{s.answered}
              </span>
              <span role="cell">{fmtSecs(s.ms)}</span>
            </div>
          ))}
        </div>

        <div className="mic-review">
          {state.results.map((r, i) => {
            const card = CARD_BY_ID.get(state.rounds[i].cardId)!;
            const b = getBone(card.boneId)!;
            const what = card.kind === "tap" || card.kind === "name" ? landmarkOf(card)?.name : card.kind === "skull" || card.kind === "skulltap" ? skullPartOf(card)?.name : b.name;
            return (
              <div key={i} className={`mic-review__item ${r.correct ? "is-ok" : "is-bad"}`}>
                {r.correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                <div>
                  <strong>{what}</strong>
                  <p className="subtle">
                    {b.name} · {state.players[r.player]?.name}
                  </p>
                </div>
                <span className="mic-review__pts">{r.timedOut ? "—" : fmtSecs(r.ms)}</span>
              </div>
            );
          })}
        </div>

        <div className="row">
          {room.isHost ? (
            <Button variant="primary" icon={<RotateCcw size={18} />} onClick={() => room.publishState(newDuel(room))}>
              Revancha
            </Button>
          ) : (
            <p className="muted osteo-duel__wait">
              <Swords size={16} /> Si el anfitrión pide revancha, empieza aquí mismo.
            </p>
          )}
          <Button variant="ghost" icon={<LogOut size={18} />} onClick={onExit}>
            {room.isHost ? "Volver a la sala" : "Salir"}
          </Button>
        </div>
      </div>
    </div>
  );
}
