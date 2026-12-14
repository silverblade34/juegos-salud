import { Suspense, lazy, useLayoutEffect, useRef } from "react";
import { CheckCircle2, Hand, Info, X, XCircle } from "lucide-react";
import { Rng } from "@/core/rng";
import { Button } from "@/ui/Button";
import { OptionList } from "@/ui/OptionList";
import { SKULL_PARTS, getBone, regionLabel, type BoneDef, type V3, type View } from "./bones";
import { landmarkOf, optionsFor, promptFor, skullPartOf, type Card } from "./deck";
import type { Marker } from "./BoneViewer";

/** Piezas compartidas por el juego individual y el duelo online */

export const BoneViewer = lazy(() => import("./BoneViewer").then((m) => ({ default: m.BoneViewer })));

export interface Round {
  card: Card;
  mirror: boolean;
  options: string[];
  answer: number;
  seed: number;
}

export function makeRound(card: Card, rng: Rng): Round {
  const mirror = card.kind === "side" ? rng.next() < 0.5 : false;
  const { options, answer } = optionsFor(card, rng);
  return { card, mirror, options, answer: card.kind === "side" ? (mirror ? 1 : 0) : answer, seed: rng.int(1e9) };
}

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** ¿El toque corresponde al accidente pedido? Acierta si cae cerca de él o si es el accidente más cercano. */
export function judgeTap(bone: BoneDef, targetId: string, p: V3) {
  const pts = bone.landmarks.filter((l) => l.pos);
  const xs = pts.map((l) => l.pos![0]), ys = pts.map((l) => l.pos![1]), zs = pts.map((l) => l.pos![2]);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Math.max(...zs) - Math.min(...zs), 30);
  const target = pts.find((l) => l.id === targetId)!;
  const dT = dist(p, target.pos!);
  const nearest = pts.reduce((a, l) => (dist(p, l.pos!) < dist(p, a.pos!) ? l : a), pts[0]);
  return dT <= Math.max(6, size * 0.06) || (nearest.id === targetId && dT <= size * 0.2);
}

export const samePart = (a: string, b: string) => SKULL_PARTS.find((p) => p.mesh === a)?.name === SKULL_PARTS.find((p) => p.mesh === b)?.name;

/** Corrige una respuesta (opción elegida o toque sobre el hueso) */
export function judgeAnswer(round: Pick<Round, "card" | "answer">, ans: { choice?: number; tap?: { pos: V3; mesh: string } }): boolean {
  const { card } = round;
  if (card.kind === "tap") return !!ans.tap && judgeTap(getBone(card.boneId)!, card.target!, ans.tap.pos);
  if (card.kind === "skulltap") return !!ans.tap && samePart(ans.tap.mesh, card.target!);
  return ans.choice === round.answer;
}

export const isTapCard = (c: Card) => c.kind === "tap" || c.kind === "skulltap";

/** Lienzo 3D de una ronda: vista, marcadores y resaltado según el estado de la respuesta */
export function RoundStage({
  round,
  answered,
  tap,
  viewKey,
  onTap
}: {
  round: Round;
  answered: boolean | null;
  tap: { pos: V3; mesh: string } | null;
  viewKey: string;
  onTap?: (pos: V3, mesh: string) => void;
}) {
  const card = round.card;
  const bone = getBone(card.boneId)!;
  const lm = landmarkOf(card);
  const part = skullPartOf(card);
  const markers: Marker[] = [];
  if (card.kind === "name" && lm?.pos) markers.push({ id: lm.id, pos: lm.pos, tone: answered === null ? "target" : answered ? "ok" : "bad", label: answered !== null ? lm.name : undefined });
  if (card.kind === "tap" && answered !== null && lm?.pos) {
    markers.push({ id: lm.id, pos: lm.pos, tone: "ok", label: lm.name });
    if (!answered && tap) markers.push({ id: "_tap", pos: tap.pos, tone: "bad" });
  }
  const highlight = card.kind === "skull" ? [card.target!] : card.kind === "skulltap" && answered !== null ? SKULL_PARTS.filter((p) => p.name === part?.name).map((p) => p.mesh) : undefined;
  const view: View = card.kind === "name" ? lm!.view : card.kind === "skull" ? part!.view : card.kind === "skulltap" && answered !== null ? part!.view : card.kind === "tap" && answered !== null ? lm!.view : bone.view;
  return (
    <Stage>
      <BoneViewer
        key={bone.file}
        file={bone.file}
        mirror={round.mirror}
        view={view}
        viewKey={viewKey}
        highlight={highlight}
        dimOthers={card.kind === "skull"}
        viewLeft={(card.kind === "skull" || (card.kind === "skulltap" && answered !== null)) && !!card.target?.endsWith("-l")}
        markers={markers}
        onTap={isTapCard(card) && answered === null ? onTap : undefined}
        autoRotate={card.kind === "bone" && answered === null}
      />
    </Stage>
  );
}

/** Consigna, alternativas y retroalimentación de una ronda */
export function RoundCard({
  round,
  answered,
  chosen,
  onChoose,
  canAnswer = true,
  waiting,
  extra,
  action
}: {
  round: Round;
  answered: boolean | null;
  chosen: number | null;
  onChoose: (i: number) => void;
  /** En el duelo, el jugador que no tiene el turno solo mira */
  canAnswer?: boolean;
  /** Texto en lugar de las alternativas cuando no se puede responder */
  waiting?: React.ReactNode;
  extra?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const card = round.card;
  const bone = getBone(card.boneId)!;
  const lm = landmarkOf(card);
  const part = skullPartOf(card);
  const isChoice = !isTapCard(card);
  const info = card.kind === "tap" || card.kind === "name" ? lm!.info : card.kind === "skull" || card.kind === "skulltap" ? part!.info : bone.info;
  const answerName = card.kind === "tap" || card.kind === "name" ? lm!.name : card.kind === "skull" || card.kind === "skulltap" ? part!.name : card.kind === "side" ? (round.mirror ? "Lado izquierdo" : "Lado derecho") : bone.name;
  return (
    <div className="panel osteo__card">
      <div className="osteo__cardhead">
        <span className="osteo__tag">{isTapCard(card) ? "Toca" : card.kind === "side" ? "Lado" : "Identifica"}</span>
        <span className="subtle">
          {regionLabel(card.region)}
          {card.kind === "tap" || card.kind === "name" || card.kind === "side" ? ` · ${bone.name}` : ""}
        </span>
      </div>
      <h3 className="osteo__prompt">{promptFor(card)}</h3>

      {answered === null && !canAnswer && waiting}
      {isChoice && answered === null && canAnswer &&
        (card.kind === "side" ? (
          <div className="osteo__side">
            <Button onClick={() => onChoose(0)}>Lado derecho</Button>
            <Button onClick={() => onChoose(1)}>Lado izquierdo</Button>
          </div>
        ) : (
          <OptionList options={round.options} chosen={chosen} correct={null} onChoose={onChoose} />
        ))}

      {answered !== null && (
        <div className={`osteo__feedback ${answered ? "is-ok" : "is-bad"}`}>
          <div className="osteo__verdict">
            {answered ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
            <strong>{answered ? "Correcto" : "Incorrecto"}</strong>
            <span>· {answerName}</span>
          </div>
          <p>
            <Info size={14} /> {info}
          </p>
          {extra}
          {action}
        </div>
      )}
    </div>
  );
}

/** El lienzo 3D ocupa el espacio que deja libre la tarjeta inferior, así el hueso nunca queda tapado */
export function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="osteo__canvas">
      <Suspense fallback={<div className="osteo-loading">Cargando hueso</div>}>{children}</Suspense>
    </div>
  );
}

export function Dock({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const set = () => document.documentElement.style.setProperty("--osteo-dock", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--osteo-dock");
    };
  }, []);
  return (
    <div className="osteo__dock" ref={ref}>
      {children}
    </div>
  );
}

export function Coach({ onClose }: { onClose: () => void }) {
  return (
    <div className="mic__coach">
      <Hand size={18} />
      <span>Arrastra para girar el hueso, pellizca para acercar y toca para responder.</span>
      <button onClick={onClose} aria-label="Cerrar ayuda">
        <X size={16} />
      </button>
    </div>
  );
}

