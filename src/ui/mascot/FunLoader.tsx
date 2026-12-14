import { useEffect, useState } from "react";
import { Mascot } from "./Mascot";
import "./loader.css";

const ECG = "M0 26 H60 L68 26 L74 10 L82 36 L88 20 L94 26 H150 L158 26 L164 10 L172 36 L178 20 L184 26 H240";

const PHRASES = [
  "Tomando la presión al servidor…",
  "Lavándonos las manos 20 segundos…",
  "Calentando el microscopio…",
  "Buscando el estetoscopio…",
  "Ordenando 206 huesos…",
  "Despertando al residente…",
  "Contando glóbulos rojos…",
  "Revisando la historia clínica…",
  "Ajustando la camilla…",
  "Preparando la guardia…"
];

/**
 * Pantalla de carga con la mascota corriendo sobre un electrocardiograma.
 * `full` ocupa toda la pantalla (cambio de ruta); sin él se adapta a su contenedor.
 * Aparece tras un breve retraso para no parpadear en cargas instantáneas.
 */
export function FunLoader({ full = false, label, delay = 150 }: { full?: boolean; label?: string; delay?: number }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * PHRASES.length));
  const [visible, setVisible] = useState(delay === 0);
  useEffect(() => {
    const show = setTimeout(() => setVisible(true), delay);
    const t = setInterval(() => setI((n) => (n + 1) % PHRASES.length), 2200);
    return () => {
      clearTimeout(show);
      clearInterval(t);
    };
  }, [delay]);
  return (
    <div className={`fun-loader ${full ? "fun-loader--full" : ""} ${visible ? "is-visible" : ""}`} role="status" aria-live="polite">
      <div className="fun-loader__stage">
        <svg className="fun-loader__ecg" viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden>
          <path className="fun-loader__base" d={ECG} />
          <path className="fun-loader__trace" d={ECG} pathLength={100} />
        </svg>
        <div className="fun-loader__runner">
          <Mascot mood="run" size={64} title="" />
        </div>
      </div>
      <p key={label ? "label" : i} className="fun-loader__text">
        {label ?? PHRASES[i]}
      </p>
    </div>
  );
}
