import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { sfx } from "@/core/audio/sfx";
import "./dial.css";

const SPACING = 14;

interface Props {
  /** Se llama con vueltas (+ derecha / - izquierda) */
  onTurn: (turns: number) => void;
  leftLabel: string;
  rightLabel: string;
  /** píxeles de arrastre por vuelta completa */
  pxPerTurn?: number;
  /** vueltas por toque de los botones laterales */
  step?: number;
  ariaLabel: string;
}

/**
 * Rueda horizontal estilo cámara de celular: se arrastra con el dedo y las marcas
 * se desplazan como una perilla real. Con teclado: flechas izquierda/derecha.
 */
export function Dial({ onTurn, leftLabel, rightLabel, pxPerTurn = 360, step = 0.05, ariaLabel }: Props) {
  const [offset, setOffset] = useState(0);
  const drag = useRef<{ x: number; acc: number } | null>(null);
  const repeat = useRef<number | undefined>(undefined);

  const tickFeedback = (prev: number, next: number) => {
    if (Math.floor(prev / SPACING) !== Math.floor(next / SPACING)) {
      sfx.tick();
      if ("vibrate" in navigator) navigator.vibrate?.(4);
    }
  };

  const apply = (dx: number) => {
    setOffset((o) => {
      tickFeedback(o, o + dx);
      return o + dx;
    });
    onTurn(dx / pxPerTurn);
  };

  useEffect(() => () => clearInterval(repeat.current), []);

  const hold = (dir: 1 | -1) => {
    const once = () => apply(dir * step * pxPerTurn);
    once();
    clearInterval(repeat.current);
    repeat.current = window.setInterval(once, 90);
  };
  const release = () => clearInterval(repeat.current);

  return (
    <div className="dial-wrap">
    <div className="dial">
      <button type="button" className="dial__btn" aria-label={leftLabel} onPointerDown={() => hold(-1)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}>
        <ChevronLeft size={20} />
      </button>
      <div
        className="dial__track"
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuetext={`${leftLabel} / ${rightLabel}`}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, acc: 0 };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dx = e.clientX - drag.current.x;
          drag.current.x = e.clientX;
          if (dx) apply(dx);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") apply(step * pxPerTurn);
          if (e.key === "ArrowLeft") apply(-step * pxPerTurn);
        }}
      >
        <div className="dial__ticks" style={{ transform: `translateX(${(offset % (SPACING * 5)) - SPACING * 5}px)` }}>
          {Array.from({ length: 60 }, (_, i) => (
            <i key={i} className={i % 5 === 0 ? "is-major" : ""} />
          ))}
        </div>
        <span className="dial__needle" />
      </div>
      <button type="button" className="dial__btn" aria-label={rightLabel} onPointerDown={() => hold(1)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}>
        <ChevronRight size={20} />
      </button>
    </div>
    <div className="dial__caption" aria-hidden>
      <span><ChevronLeft size={12} /> {leftLabel}</span>
      <span>{rightLabel} <ChevronRight size={12} /></span>
    </div>
    </div>
  );
}
