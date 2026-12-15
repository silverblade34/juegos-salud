import { Check, X } from "lucide-react";

interface TubeStyle {
  cap: string;
  capDark: string;
  liquid: string;
  tag: string;
}

function tubeStyle(label: string): TubeStyle {
  const s = label.toLowerCase();
  if (s.includes("lila") || s.includes("morado") || s.includes("edta")) {
    return { cap: "#a855f7", capDark: "#6b21a8", liquid: "#991b1b", tag: "EDTA" };
  }
  if (s.includes("celeste") || s.includes("citrato")) {
    return { cap: "#38bdf8", capDark: "#0369a1", liquid: "#991b1b", tag: "Citrato" };
  }
  if (s.includes("verde") || s.includes("heparina")) {
    return { cap: "#22c55e", capDark: "#15803d", liquid: "#991b1b", tag: "Heparina" };
  }
  if (s.includes("gris") || s.includes("fluoruro")) {
    return { cap: "#94a3b8", capDark: "#475569", liquid: "#991b1b", tag: "Fluoruro" };
  }
  if (s.includes("amarillo") || s.includes("gel")) {
    return { cap: "#facc15", capDark: "#a16207", liquid: "#b91c1c", tag: "Gel / Suero" };
  }
  return { cap: "#ef4444", capDark: "#991b1b", liquid: "#b91c1c", tag: "Sin aditivo" };
}

/** Selector visual de tubos de extracción sanguínea para preguntas prácticas de laboratorio */
export function TubePicker({
  options,
  chosen,
  correct,
  onChoose,
  disabled
}: {
  options: string[];
  chosen: number | null;
  correct: number | null;
  onChoose: (i: number) => void;
  disabled?: boolean;
}) {
  const revealed = chosen !== null && correct !== null;
  return (
    <div className="mp-tubes" role="radiogroup" aria-label="Selecciona el tubo correcto">
      {options.map((label, i) => {
        const st = tubeStyle(label);
        const isCorrect = revealed && i === correct;
        const isWrong = revealed && i === chosen && i !== correct;
        const cls = ["mp-tube", isCorrect && "is-correct", isWrong && "is-wrong"].filter(Boolean).join(" ");
        return (
          <button
            key={i}
            type="button"
            className={cls}
            disabled={disabled || revealed}
            onClick={() => onChoose(i)}
          >
            <span className="mp-tube__key">{String.fromCharCode(65 + i)}</span>
            {isCorrect && (
              <span className="mp-tube__mark is-ok">
                <Check size={14} />
              </span>
            )}
            {isWrong && (
              <span className="mp-tube__mark is-bad">
                <X size={14} />
              </span>
            )}
            <svg viewBox="0 0 56 108" className="mp-tube__svg" aria-hidden>
              <defs>
                <linearGradient id={`tg-${i}`} x1="0" x2="1">
                  <stop offset="0" stopColor="#ffffff" stopOpacity="0.4" />
                  <stop offset="0.35" stopColor="#e2e8f0" stopOpacity="0.16" />
                  <stop offset="1" stopColor="#94a3b8" stopOpacity="0.25" />
                </linearGradient>
              </defs>
              {/* cuerpo de vidrio */}
              <path d="M16 26h24v64a12 12 0 0 1-24 0V26z" fill={`url(#tg-${i})`} stroke="#cbd5e1" strokeWidth="1.6" />
              {/* sangre */}
              <path d="M17.5 58h21v31a10.5 10.5 0 0 1-21 0V58z" fill={st.liquid} opacity="0.9" />
              {/* etiqueta blanca */}
              <rect x="18" y="42" width="20" height="24" rx="2" fill="#f8fafc" opacity="0.92" />
              <line x1="21" y1="48" x2="35" y2="48" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="21" y1="53" x2="32" y2="53" stroke="#cbd5e1" strokeWidth="1.6" strokeLinecap="round" />
              {/* tapón de color */}
              <rect x="13" y="8" width="30" height="17" rx="4" fill={st.cap} stroke={st.capDark} strokeWidth="1.5" />
              <rect x="15" y="21" width="26" height="6" rx="1.5" fill={st.capDark} />
              <ellipse cx="22" cy="13" rx="4" ry="1.8" fill="#fff" opacity="0.38" />
            </svg>
            <strong className="mp-tube__label">{label}</strong>
            <small className="mp-tube__tag">{st.tag}</small>
          </button>
        );
      })}
    </div>
  );
}
