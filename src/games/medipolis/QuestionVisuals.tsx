import { useMemo, useState } from "react";
import { Check, CheckSquare, RotateCcw, Square } from "lucide-react";
import type { QuestionVisual } from "@/core/content/schema";
import { Button } from "@/ui/Button";
import { OptionList } from "@/ui/OptionList";
import { TubePicker } from "./TubePicker";

interface VisualProps {
  visual: QuestionVisual;
  /** Semilla estable (p. ej. el enunciado) para barajar igual en todos los clientes */
  seed: string;
  options: string[];
  order: number[];
  chosen: number | null;
  correct: number | null;
  correctIndex: number;
  onChoose: (i: number) => void;
  disabled?: boolean;
}

/** Despachador de preguntas visuales e interactivas de MediPolis */
export function QuestionVisualView({ visual, seed, options, order, chosen, correct, correctIndex, onChoose, disabled }: VisualProps) {
  switch (visual.kind) {
    case "tubes":
      return <TubePicker options={options} chosen={chosen} correct={correct} onChoose={onChoose} disabled={disabled} />;
    case "smear":
      return (
        <>
          <SmearView specimen={visual.specimen} />
          <OptionList options={options} chosen={chosen} correct={correct} onChoose={onChoose} disabled={disabled} />
        </>
      );
    case "lab-panel":
      return (
        <>
          <LabPanelView items={visual.items} />
          <OptionList options={options} chosen={chosen} correct={correct} onChoose={onChoose} disabled={disabled} />
        </>
      );
    case "sample-check":
      return (
        <>
          <SampleCheckView issue={visual.issue} />
          <OptionList options={options} chosen={chosen} correct={correct} onChoose={onChoose} disabled={disabled} />
        </>
      );
    case "hotspot":
      return <HotspotView diagram={visual.diagram} options={options} order={order} chosen={chosen} correct={correct} onChoose={onChoose} disabled={disabled} />;
    case "order":
      return <OrderView steps={visual.steps} seed={seed} options={options} chosen={chosen} correct={correct} correctIndex={correctIndex} onChoose={onChoose} disabled={disabled} />;
    case "multi":
      return <MultiView answers={visual.answers} options={options} order={order} chosen={chosen} correct={correct} correctIndex={correctIndex} onChoose={onChoose} disabled={disabled} />;
  }
}

/* --------------------------------------------------- 1. Frotis al microscopio */

function SmearView({ specimen }: { specimen: Extract<QuestionVisual, { kind: "smear" }>["specimen"] }) {
  return (
    <div className="mp-vis-box">
      <svg viewBox="0 0 180 180" className="mp-smear" aria-label="Campo microscópico">
        <defs>
          <radialGradient id="mp-scope" cx="50%" cy="45%" r="55%">
            <stop offset="0" stopColor="#fdebf3" />
            <stop offset="0.82" stopColor="#f5d0e2" />
            <stop offset="1" stopColor="#c49cb4" />
          </radialGradient>
        </defs>
        <circle cx="90" cy="90" r="84" fill="url(#mp-scope)" stroke="#334155" strokeWidth="6" />
        {/* eritrocitos de fondo */}
        {[
          [36, 52], [140, 48], [32, 126], [144, 130], [64, 148], [116, 148], [52, 32], [126, 32]
        ].map(([cx, cy], idx) => (
          <g key={idx} opacity="0.82">
            <circle cx={cx} cy={cy} r="13" fill="#e57373" stroke="#c62828" strokeWidth="1.2" />
            <circle cx={cx} cy={cy} r="5" fill="#f8bbd0" opacity="0.7" />
          </g>
        ))}

        {specimen === "neutrophil" && (
          <g>
            <circle cx="90" cy="90" r="32" fill="#f3e5f5" stroke="#ab47bc" strokeWidth="1.5" opacity="0.92" />
            <path d="M72 86c0-10 12-10 12 0c0 6 12 6 12-4c0-9 14-8 14 4c0 12-14 14-16 6c-3 10-22 8-22-6z" fill="#4a148c" />
            <g fill="#8e24aa" opacity="0.45">
              {[[76, 104], [88, 108], [102, 104], [96, 72], [80, 74]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="1.6" />
              ))}
            </g>
          </g>
        )}

        {specimen === "eosinophil" && (
          <g>
            <circle cx="90" cy="90" r="32" fill="#fce4ec" stroke="#d81b60" strokeWidth="1.5" />
            <ellipse cx="78" cy="86" rx="10" ry="13" fill="#4a148c" />
            <ellipse cx="102" cy="86" rx="10" ry="13" fill="#4a148c" />
            <path d="M84 86h12" stroke="#4a148c" strokeWidth="4" />
            <g fill="#ff6d00">
              {[[72, 104], [82, 109], [92, 106], [104, 105], [70, 72], [90, 68], [108, 72], [88, 98], [98, 112]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="3.2" />
              ))}
            </g>
          </g>
        )}

        {specimen === "sickle" && (
          <g>
            <path d="M62 72c18-12 46-4 54 14c-14-4-32-2-42 10c-8 10-8 22-2 30c-16-8-22-34-10-54z" fill="#d32f2f" stroke="#8e0000" strokeWidth="1.6" />
            <path d="M98 112c14-14 34-8 38 6c-12-2-22 2-28 12c-8-4-14-10-10-18z" fill="#e53935" stroke="#8e0000" strokeWidth="1.4" />
          </g>
        )}

        {specimen === "platelet-clump" && (
          <g fill="#7b1fa2" stroke="#4a148c" strokeWidth="0.9">
            {[
              [82, 84], [92, 80], [98, 90], [88, 96], [78, 94], [104, 82], [84, 74], [96, 100], [74, 86], [106, 94]
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={4.5 + (i % 3)} />
            ))}
          </g>
        )}

        {specimen === "rouleaux" && (
          <g>
            {[0, 1, 2, 3, 4].map((i) => (
              <ellipse key={i} cx={70 + i * 11} cy={84 + i * 4} rx="11" ry="14" fill="#e57373" stroke="#b71c1c" strokeWidth="1.4" />
            ))}
          </g>
        )}

        {specimen === "basophil" && (
          <g>
            <circle cx="90" cy="90" r="31" fill="#ede7f6" stroke="#5e35b1" strokeWidth="1.5" />
            <ellipse cx="90" cy="90" rx="18" ry="15" fill="#4527a0" opacity="0.6" />
            <g fill="#1a0033">
              {[[76, 78], [88, 72], [102, 78], [72, 92], [84, 90], [98, 92], [106, 96], [78, 104], [92, 106], [100, 84], [86, 98]].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="4.2" />
              ))}
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}

/* ------------------------------------------------ 2. Hoja de resultados lab */

function LabPanelView({ items }: { items: Extract<QuestionVisual, { kind: "lab-panel" }>["items"] }) {
  return (
    <div className="mp-lab-panel">
      <div className="mp-lab-panel__head">
        <span>Parámetro</span>
        <span>Resultado</span>
        <span>Referencia</span>
      </div>
      {items.map((it, i) => (
        <div key={i} className="mp-lab-panel__row">
          <strong>{it.label}</strong>
          <span className={`mp-lab-val is-${it.flag}`}>
            {it.value} {it.unit}
            {it.flag !== "normal" && <em>{it.flag === "high" ? "↑" : "↓"}</em>}
          </span>
          <small>{it.ref}</small>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------- 3. Muestra preanalítica visual */

function SampleCheckView({ issue }: { issue: Extract<QuestionVisual, { kind: "sample-check" }>["issue"] }) {
  const isBlue = issue === "underfilled";
  const isPurple = issue === "clotted";
  const cap = isBlue ? "#38bdf8" : isPurple ? "#a855f7" : "#facc15";
  const capDark = isBlue ? "#0369a1" : isPurple ? "#6b21a8" : "#a16207";
  const serum =
    issue === "hemolyzed"
      ? "#ef4444"
      : issue === "lipemic"
        ? "#f8fafc"
        : issue === "icteric"
          ? "#eab308"
          : "#fde047";

  return (
    <div className="mp-vis-box">
      <svg viewBox="0 0 120 130" className="mp-sample-svg" aria-label="Muestra de laboratorio">
        {/* tubo */}
        <path d="M42 28h36v74a18 18 0 0 1-36 0V28z" fill="#1e293b" stroke="#cbd5e1" strokeWidth="2" />
        {/* tapón */}
        <rect x="38" y="8" width="44" height="19" rx="5" fill={cap} stroke={capDark} strokeWidth="1.8" />
        <rect x="40" y="23" width="40" height="6" rx="2" fill={capDark} />

        {isBlue ? (
          <>
            {/* línea de enrase */}
            <line x1="36" y1="46" x2="84" y2="46" stroke="#38bdf8" strokeWidth="2" strokeDasharray="3 2" />
            <text x="88" y="49" fill="#38bdf8" fontSize="8" fontWeight="700">9:1</text>
            {/* sangre muy por debajo */}
            <path d="M44 82h32v20a16 16 0 0 1-32 0V82z" fill="#991b1b" />
          </>
        ) : isPurple ? (
          <>
            <path d="M44 48h32v54a16 16 0 0 1-32 0V48z" fill="#991b1b" />
            {/* coágulo visible */}
            <path d="M50 74c6-8 18-6 20 4c2 9-8 16-16 12c-7-3-8-10-4-16z" fill="#3b0712" stroke="#fca5a5" strokeWidth="1" />
          </>
        ) : (
          <>
            {/* paquete globular abajo */}
            <path d="M44 76h32v26a16 16 0 0 1-32 0V76z" fill="#7f1d1d" />
            {/* suero/plasma arriba */}
            <rect x="44" y="46" width="32" height="30" fill={serum} opacity={issue === "lipemic" ? 0.92 : 0.85} />
          </>
        )}

        {/* etiqueta o falta de etiqueta */}
        {issue === "unlabeled" ? (
          <text x="60" y="64" textAnchor="middle" fill="#fca5a5" fontSize="9" fontWeight="800">SIN RÓTULO</text>
        ) : (
          <rect x="45" y="50" width="30" height="24" rx="2" fill="#f8fafc" opacity="0.28" />
        )}
      </svg>
    </div>
  );
}

/* ------------------------------------------- 4. Zonas anatómicas clicables */

const HOTSPOTS: Record<Extract<QuestionVisual, { kind: "hotspot" }>["diagram"], [number, number][]> = {
  "arm-vein": [
    [98, 72],
    [66, 76],
    [130, 78],
    [98, 114]
  ],
  "finger-capillary": [
    [114, 54],
    [88, 54],
    [88, 30],
    [88, 92]
  ],
  "heel-neonatal": [
    [56, 100],
    [90, 120],
    [90, 64],
    [80, 28]
  ]
};

function HotspotView({
  diagram,
  options,
  order,
  chosen,
  correct,
  onChoose,
  disabled
}: {
  diagram: Extract<QuestionVisual, { kind: "hotspot" }>["diagram"];
  options: string[];
  order: number[];
  chosen: number | null;
  correct: number | null;
  onChoose: (i: number) => void;
  disabled?: boolean;
}) {
  const revealed = chosen !== null && correct !== null;
  const pts = HOTSPOTS[diagram];
  return (
    <div className="stack" style={{ ["--gap" as string]: "10px" }}>
      <div className="mp-vis-box">
        <svg viewBox="0 0 180 140" className="mp-hotspot-svg" aria-label="Esquema anatómico">
          {diagram === "arm-vein" && (
            <g>
              <path d="M52 12h76l-8 116H60z" fill="#e6b89c" stroke="#b98366" strokeWidth="2" />
              <path d="M56 58c24 8 44 8 68 0" fill="none" stroke="#c89678" strokeWidth="1.5" strokeDasharray="3 3" />
              {/* venas: cefálica, mediana cubital, basílica */}
              <path d="M68 18c-4 32-2 68 2 104" fill="none" stroke="#38bdf8" strokeWidth="4" opacity="0.7" />
              <path d="M124 18c4 32 4 68 0 104" fill="none" stroke="#38bdf8" strokeWidth="4" opacity="0.7" />
              <path d="M68 62c18 14 38 14 56 4" fill="none" stroke="#0284c7" strokeWidth="5.5" opacity="0.85" />
            </g>
          )}
          {diagram === "finger-capillary" && (
            <g>
              <path d="M62 126V52a28 28 0 0 1 56 0v74z" fill="#e6b89c" stroke="#b98366" strokeWidth="2" />
              <ellipse cx="90" cy="48" rx="16" ry="20" fill="#f5d5c6" opacity="0.65" />
            </g>
          )}
          {diagram === "heel-neonatal" && (
            <g>
              <path d="M66 16c-12 24-22 52-20 82c2 20 22 30 44 30s42-10 44-30c2-30-8-58-20-82z" fill="#e6b89c" stroke="#b98366" strokeWidth="2" />
              <path d="M56 88l34 20l34-20" fill="none" stroke="#fb7185" strokeWidth="1.5" strokeDasharray="3 3" />
            </g>
          )}
          {options.map((_, shownIdx) => {
            const origIdx = order[shownIdx] ?? shownIdx;
            const [cx, cy] = pts[origIdx] ?? [90, 70];
            const isCorrect = revealed && shownIdx === correct;
            const isWrong = revealed && shownIdx === chosen && shownIdx !== correct;
            const fill = isCorrect ? "#22c55e" : isWrong ? "#ef4444" : "#0ea5e9";
            return (
              <g
                key={shownIdx}
                className={`mp-hotspot-pin ${disabled || revealed ? "is-disabled" : ""}`}
                onClick={() => !disabled && !revealed && onChoose(shownIdx)}
              >
                <circle cx={cx} cy={cy} r="13" fill={fill} stroke="#ffffff" strokeWidth="2.2" />
                <text x={cx} y={cy + 4} textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="800">
                  {String.fromCharCode(65 + shownIdx)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <OptionList options={options} chosen={chosen} correct={correct} onChoose={onChoose} disabled={disabled} />
    </div>
  );
}

/* ------------------------------------------- 5. Ordenar pasos en secuencia */

/** Barajado determinista (mismo resultado en todos los clientes de la sala) */
function seededShuffle(n: number, seed: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // nunca mostrar los pasos ya ordenados
  if (a.every((v, i) => v === i)) a.push(a.shift()!);
  return a;
}

function OrderView({
  steps,
  seed,
  options,
  chosen,
  correct,
  correctIndex,
  onChoose,
  disabled
}: {
  steps: string[];
  seed: string;
  options: string[];
  chosen: number | null;
  correct: number | null;
  correctIndex: number;
  onChoose: (i: number) => void;
  disabled?: boolean;
}) {
  const [seq, setSeq] = useState<number[]>([]);
  const revealed = chosen !== null && correct !== null;
  const stepOrder = useMemo(() => seededShuffle(steps.length, seed), [steps.length, seed]);

  const toggle = (origIdx: number) => {
    if (disabled || revealed) return;
    setSeq((prev) => (prev.includes(origIdx) ? prev.filter((x) => x !== origIdx) : [...prev, origIdx]));
  };

  const confirm = () => {
    if (disabled || revealed || seq.length !== steps.length) return;
    const ok = seq.every((val, idx) => val === idx);
    if (ok) {
      onChoose(correctIndex);
      return;
    }
    // el motor evalúa un índice de alternativa: enviamos cualquiera distinta a la correcta
    onChoose(options.findIndex((_, i) => i !== correctIndex));
  };

  return (
    <div className="stack" style={{ ["--gap" as string]: "8px" }}>
      <p className="subtle" style={{ margin: 0 }}>
        Toca los pasos en el orden correcto ({seq.length}/{steps.length}):
      </p>
      {stepOrder.map((origIdx) => {
        const pos = seq.indexOf(origIdx);
        const cls = ["option", "mp-order-item", pos >= 0 && !revealed && "is-picked", revealed && pos === origIdx && "is-correct", revealed && pos !== origIdx && "is-wrong"].filter(Boolean).join(" ");
        return (
          <button
            key={origIdx}
            type="button"
            className={cls}
            disabled={disabled || revealed}
            onClick={() => toggle(origIdx)}
          >
            <span className="option__key">{pos >= 0 ? pos + 1 : "·"}</span>
            <span>{steps[origIdx]}</span>
          </button>
        );
      })}
      {!revealed && !disabled && (
        <div className="row" style={{ justifyContent: "space-between", marginTop: 4 }}>
          <Button type="button" variant="ghost" size="sm" icon={<RotateCcw size={14} />} onClick={() => setSeq([])} disabled={!seq.length}>
            Reiniciar
          </Button>
          <Button type="button" variant="primary" icon={<Check size={16} />} onClick={confirm} disabled={seq.length !== steps.length}>
            Confirmar orden
          </Button>
        </div>
      )}
      {revealed && (
        <div className="mp-order-ans">
          <strong>Orden correcto:</strong>
          <ol>
            {steps.map((st, i) => (
              <li key={i}>{st}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------- 6. Selección múltiple real */

function MultiView({
  answers,
  options,
  order,
  chosen,
  correct,
  correctIndex,
  onChoose,
  disabled
}: {
  answers: number[];
  options: string[];
  order: number[];
  chosen: number | null;
  correct: number | null;
  correctIndex: number;
  onChoose: (i: number) => void;
  disabled?: boolean;
}) {
  const [picked, setPicked] = useState<number[]>([]);
  const revealed = chosen !== null && correct !== null;
  const answerSet = new Set(answers);

  const toggle = (shownIdx: number) => {
    if (disabled || revealed) return;
    setPicked((prev) => (prev.includes(shownIdx) ? prev.filter((x) => x !== shownIdx) : [...prev, shownIdx]));
  };

  const confirm = () => {
    if (disabled || revealed || !picked.length) return;
    const pickedOrig = picked.map((s) => order[s] ?? s).sort((a, b) => a - b);
    const expected = [...answers].sort((a, b) => a - b);
    const ok = pickedOrig.length === expected.length && pickedOrig.every((v, i) => v === expected[i]);
    if (ok) {
      onChoose(correctIndex);
    } else {
      const wrong = options.findIndex((_, i) => i !== correctIndex);
      onChoose(wrong >= 0 ? wrong : 0);
    }
  };

  return (
    <div className="stack" style={{ ["--gap" as string]: "8px" }}>
      <p className="subtle" style={{ margin: 0 }}>
        Marca las {answers.length} opciones correctas:
      </p>
      {options.map((label, shownIdx) => {
        const origIdx = order[shownIdx] ?? shownIdx;
        const isPicked = picked.includes(shownIdx);
        const isRight = revealed && answerSet.has(origIdx);
        const isWrong = revealed && isPicked && !answerSet.has(origIdx);
        const cls = ["option", isPicked && !revealed && "is-picked", isRight && "is-correct", isWrong && "is-wrong"].filter(Boolean).join(" ");
        return (
          <button key={shownIdx} type="button" className={cls} disabled={disabled || revealed} onClick={() => toggle(shownIdx)}>
            <span className="option__key">{isPicked ? <CheckSquare size={15} /> : <Square size={15} />}</span>
            <span>{label}</span>
          </button>
        );
      })}
      {!revealed && !disabled && (
        <Button type="button" variant="primary" icon={<Check size={16} />} onClick={confirm} disabled={picked.length !== answers.length}>
          Confirmar ({picked.length}/{answers.length})
        </Button>
      )}
    </div>
  );
}
