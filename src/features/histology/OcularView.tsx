import { useEffect, useRef } from "react";
import { FIELD, renderField } from "./specimens";
import "./ocular.css";

export type Magnification = 10 | 40 | 100;

/** Ancho del campo visible (en px del campo) para cada objetivo */
const VIEW_WIDTH: Record<Magnification, number> = { 10: FIELD, 40: 760, 100: 340 };

interface Props {
  specimenId: string | null;
  seed: number;
  mag: Magnification;
  /** Desenfoque sin unidad (0 = enfocado, ~14 = muy desenfocado). Se escala al tamaño del lente. */
  blur?: number;
  /** Intensidad de luz 0..1 */
  light?: number;
  pannable?: boolean;
  label?: string;
}

/* Texturas compartidas: grano fino y motas de polvo del ocular (no se mueven con la platina) */
let grain: HTMLCanvasElement | null = null;
function grainTile() {
  if (grain) return grain;
  grain = document.createElement("canvas");
  grain.width = grain.height = 192;
  const g = grain.getContext("2d")!;
  const img = g.createImageData(192, 192);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 90;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return grain;
}
const DUST = Array.from({ length: 7 }, (_, i) => {
  const a = i * 2.39996;
  const d = 0.12 + ((i * 37) % 30) / 100;
  return { x: 0.5 + Math.cos(a) * d, y: 0.5 + Math.sin(a) * d, r: 0.012 + ((i * 13) % 7) / 500 };
});

const supportsCtxFilter = typeof document !== "undefined" && typeof document.createElement("canvas").getContext("2d")?.filter === "string";

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** Vista circular del ocular. Arrastra para mover la platina. */
export function OcularView({ specimenId, seed, mag, blur = 0, light = 1, pannable = true, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pan = useRef({ x: 0, y: 0 });
  const drawRef = useRef<() => void>(() => {});

  useEffect(() => {
    pan.current = { x: 0, y: 0 };
  }, [specimenId, seed]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const D = Math.round(canvas.clientWidth * dpr);
      if (!D) return;
      if (canvas.width !== D) canvas.width = canvas.height = D;
      const ctx = canvas.getContext("2d")!;
      ctx.save();
      ctx.fillStyle = "#050608";
      ctx.fillRect(0, 0, D, D);
      // desenfoque relativo al tamaño del lente, igual en celular y escritorio
      const blurPx = blur * D * 0.003;
      const bright = 0.36 + light * 0.86;
      const contrast = 1 - Math.min(0.4, blur * 0.035);
      const filter = `blur(${blurPx.toFixed(2)}px) brightness(${bright.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${(0.85 + light * 0.25).toFixed(3)})`;
      if (specimenId) {
        const field = renderField(specimenId, seed);
        const V = VIEW_WIDTH[mag];
        const max = (FIELD - V) / 2;
        pan.current.x = Math.max(-max, Math.min(max, pan.current.x));
        pan.current.y = Math.max(-max, Math.min(max, pan.current.y));
        const sx = FIELD / 2 - V / 2 + pan.current.x;
        const sy = FIELD / 2 - V / 2 + pan.current.y;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        if (supportsCtxFilter) ctx.filter = filter;
        // margen para que el desenfoque no oscurezca los bordes
        const m = Math.ceil(blurPx * 2);
        const k = D / V;
        const q = field.width / FIELD;
        ctx.drawImage(field, (sx - m / k) * q, (sy - m / k) * q, (V + (2 * m) / k) * q, (V + (2 * m) / k) * q, -m, -m, D + 2 * m, D + 2 * m);
        ctx.filter = "none";
      } else {
        const g = ctx.createRadialGradient(D / 2, D / 2, 0, D / 2, D / 2, D / 2);
        g.addColorStop(0, `rgba(255,250,240,${0.85 * light})`);
        g.addColorStop(1, `rgba(200,190,170,${0.5 * light})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, D, D);
      }
      // iluminación halógena: cálida con poca luz, más blanca al subirla; foco ligeramente descentrado
      const warm = mix([255, 200, 135], [255, 254, 250], Math.min(1, light * 1.25));
      ctx.globalCompositeOperation = "multiply";
      const il = ctx.createRadialGradient(D * 0.47, D * 0.45, D * 0.05, D / 2, D / 2, D * 0.55);
      il.addColorStop(0, `rgb(${warm.join(",")})`);
      il.addColorStop(1, `rgb(${mix(warm, [170, 160, 150], 0.35).join(",")})`);
      ctx.fillStyle = il;
      ctx.fillRect(0, 0, D, D);
      // motas de polvo en el ocular (siempre fuera de foco)
      for (const d of DUST) {
        const r = d.r * D;
        const g = ctx.createRadialGradient(d.x * D, d.y * D, r * 0.3, d.x * D, d.y * D, r);
        g.addColorStop(0, "rgba(120,110,100,0.05)");
        g.addColorStop(0.75, "rgba(90,80,70,0.08)");
        g.addColorStop(1, "rgba(90,80,70,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(d.x * D, d.y * D, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // grano fino
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = ctx.createPattern(grainTile(), "repeat")!;
      ctx.fillRect(0, 0, D, D);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      // viñeta y borde del diafragma de campo
      const v = ctx.createRadialGradient(D / 2, D / 2, D * 0.3, D / 2, D / 2, D * 0.5);
      v.addColorStop(0, "rgba(0,0,0,0)");
      v.addColorStop(0.8, "rgba(0,0,0,0.28)");
      v.addColorStop(0.96, "rgba(0,0,0,0.85)");
      v.addColorStop(1, "rgba(0,0,0,1)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, D, D);
      // leve aberración cromática en el borde del campo
      ctx.globalCompositeOperation = "screen";
      ctx.strokeStyle = "rgba(80,140,255,0.10)";
      ctx.lineWidth = D * 0.012;
      ctx.beginPath();
      ctx.arc(D / 2, D / 2, D * 0.462, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // navegadores sin ctx.filter (Safari antiguo): aplicar el filtro con CSS
      canvas.style.filter = !supportsCtxFilter && specimenId ? `blur(${(blurPx / dpr).toFixed(2)}px) brightness(${bright}) contrast(${contrast})` : "";
    };
    drawRef.current = draw;
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [specimenId, seed, mag, blur, light]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    if (!pannable) return;
    let last: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const k = VIEW_WIDTH[mag] / canvas.clientWidth;
      pan.current.x -= (e.clientX - last.x) * k;
      pan.current.y -= (e.clientY - last.y) * k;
      last = { x: e.clientX, y: e.clientY };
      drawRef.current();
    };
    const up = () => (last = null);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, [mag, pannable]);

  return (
    <div className="ocular">
      <canvas ref={canvasRef} className={`ocular__lens ${pannable ? "is-pannable" : ""}`} aria-label="Vista del ocular del microscopio" />
      <div className="ocular__ring" aria-hidden />
      {label && <span className="ocular__label">{label}</span>}
    </div>
  );
}
