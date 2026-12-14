import type { CSSProperties } from "react";
import "./mascot.css";

/**
 * "Pulsito": la mascota de SaludPlay. Un corazón en pixel art con estetoscopio,
 * patitas y bracitos. Todo es SVG + CSS (sin imágenes), así pesa casi nada y se
 * ve nítido a cualquier tamaño.
 *
 * Estados:
 *  - idle   late, parpadea y se balancea
 *  - wave   saluda con el bracito
 *  - run    corre (para los loaders)
 *  - happy  salta de alegría (créditos, aciertos)
 *  - think  mira hacia arriba, pensando
 *  - sleep  ojos cerrados, respira lento
 */
export type MascotMood = "idle" | "wave" | "run" | "happy" | "think" | "sleep";

/* Mapa de píxeles del cuerpo (15 × 11). H cuerpo, h brillo, d sombra, p mejilla */
const BODY = [
  "..HHHH...HHHH..",
  ".HhhHHH.HHHHHH.",
  "HhhHHHHHHHHHHHd",
  "HhHHHHHHHHHHHHd",
  "HHHHHHHHHHHHHHd",
  ".HpHHHHHHHHHpd.",
  "..HHHHHHHHHHd..",
  "...HHHHHHHHd...",
  "....HHHHHdd....",
  ".....HHHdd.....",
  "......Hd......."
];

const COLORS: Record<string, string> = {
  H: "var(--m-body)",
  h: "var(--m-light)",
  d: "var(--m-shade)",
  p: "var(--m-cheek)"
};

function pixels(map: string[]) {
  const out: { x: number; y: number; c: string }[] = [];
  map.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (COLORS[ch]) out.push({ x, y, c: COLORS[ch] });
    })
  );
  return out;
}
const BODY_PX = pixels(BODY);

export function Mascot({
  mood = "idle",
  size = 96,
  className = "",
  title = "Pulsito, la mascota de SaludPlay",
  style
}: {
  mood?: MascotMood;
  size?: number;
  className?: string;
  /** Texto accesible; pasa "" si es decorativa */
  title?: string;
  style?: CSSProperties;
}) {
  const decorative = title === "";
  return (
    <svg
      className={`mascot mascot--${mood} ${className}`}
      viewBox="-3 -3 21 18"
      width={size}
      height={(size * 18) / 21}
      shapeRendering="crispEdges"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : title}
      style={style}
    >
      {/* sombra en el piso */}
      <ellipse className="mascot__shadow" cx="7.5" cy="14.4" rx="4.2" ry="0.6" shapeRendering="auto" />
      <g className="mascot__all">
        {/* patitas */}
        <g className="mascot__leg mascot__leg--l">
          <rect x="5" y="10" width="1" height="3" fill="var(--m-shade)" />
          <rect x="4" y="12.6" width="2" height="1" fill="var(--m-shade)" />
        </g>
        <g className="mascot__leg mascot__leg--r">
          <rect x="9" y="10" width="1" height="3" fill="var(--m-shade)" />
          <rect x="9" y="12.6" width="2" height="1" fill="var(--m-shade)" />
        </g>
        <g className="mascot__body">
          {/* bracitos */}
          <rect className="mascot__arm mascot__arm--l" x="-1" y="5" width="2" height="1" fill="var(--m-shade)" />
          <rect className="mascot__arm mascot__arm--r" x="14" y="5" width="2" height="1" fill="var(--m-shade)" />
          {BODY_PX.map((p) => (
            <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width="1.06" height="1.06" fill={p.c} />
          ))}
          {/* ojos */}
          <g className="mascot__eyes">
            <rect x="4" y="3" width="1" height="2" fill="var(--m-ink)" />
            <rect x="10" y="3" width="1" height="2" fill="var(--m-ink)" />
            <rect x="4" y="3" width="0.5" height="0.5" fill="#fff" opacity="0.85" />
            <rect x="10" y="3" width="0.5" height="0.5" fill="#fff" opacity="0.85" />
          </g>
          <g className="mascot__eyes-closed">
            <rect x="3.6" y="4.2" width="1.8" height="0.6" fill="var(--m-ink)" />
            <rect x="9.6" y="4.2" width="1.8" height="0.6" fill="var(--m-ink)" />
          </g>
          {/* boquita */}
          <rect className="mascot__mouth" x="7" y="5.6" width="1" height="0.6" fill="var(--m-ink)" />
          {/* estetoscopio: tubo en U sobre los hombros y campana plateada */}
          <g className="mascot__steth">
            <path d="M2.5 1.6 L2.5 4.6 L3.5 6.6 L5.5 7.8 L7.5 8.2 L9.5 7.8 L11.5 6.6 L12.5 4.6 L12.5 1.6" fill="none" stroke="var(--m-steth)" strokeWidth="0.55" strokeLinejoin="round" strokeLinecap="round" shapeRendering="auto" />
            <rect x="2.1" y="1" width="0.9" height="0.9" fill="var(--m-metal)" />
            <rect x="12" y="1" width="0.9" height="0.9" fill="var(--m-metal)" />
            <circle className="mascot__bell" cx="7.5" cy="9.1" r="1" fill="var(--m-metal)" stroke="var(--m-steth)" strokeWidth="0.3" shapeRendering="auto" />
          </g>
        </g>
        {/* destellos al estar feliz / zzz al dormir / signo al pensar */}
        <g className="mascot__fx mascot__fx--happy">
          <rect x="-2" y="-1" width="1" height="1" fill="var(--m-spark)" />
          <rect x="16" y="0" width="1" height="1" fill="var(--m-spark)" />
          <rect x="15" y="-2.5" width="0.8" height="0.8" fill="var(--m-spark)" />
        </g>
        <g className="mascot__fx mascot__fx--sleep" fill="var(--m-ink-soft)">
          <rect x="14" y="-1" width="2" height="0.5" />
          <rect x="15" y="-0.5" width="0.5" height="0.5" />
          <rect x="14.5" y="0" width="0.5" height="0.5" />
          <rect x="14" y="0.5" width="2" height="0.5" />
        </g>
        <g className="mascot__fx mascot__fx--think" fill="var(--m-spark)">
          <rect x="15" y="-2.6" width="2" height="0.7" />
          <rect x="16.4" y="-2" width="0.7" height="1.2" />
          <rect x="15.7" y="-1" width="1" height="0.7" />
          <rect x="15.7" y="0.2" width="1" height="0.7" />
        </g>
      </g>
    </svg>
  );
}
