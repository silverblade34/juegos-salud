import type { Rng } from "@/core/rng";

/**
 * Primitivas de dibujo compartidas por todas las muestras (canvas 2D).
 * Coordenadas en "px de campo": el campo mide FIELD x FIELD y el objetivo
 * principal va en el centro (C, C). A 10x se ve todo el campo, a 40x ~760 px
 * y a 100x ~340 px alrededor del centro. Un eritrocito mide ~34 px de diámetro (≈7.5 µm).
 */

export const FIELD = 1600;
/** Resolución real del campo (2x para que a 100x se vea nítido) */
export const FIELD_RES = 2;

/* ---------------------------------------------------------------- utilidades */

export const TAU = Math.PI * 2;
/** Centro del campo: ahí va el elemento a reconocer */
export const C = FIELD / 2;

export function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rng: Rng, wobble = 0.08, pts = 14) {
  const offs = Array.from({ length: pts }, () => 1 + (rng.next() - 0.5) * 2 * wobble);
  ctx.beginPath();
  for (let i = 0; i <= pts; i++) {
    const a0 = (i / pts) * TAU;
    const r0 = r * offs[i % pts];
    const px = x + Math.cos(a0) * r0;
    const py = y + Math.sin(a0) * r0;
    if (i === 0) ctx.moveTo(px, py);
    else {
      const am = ((i - 0.5) / pts) * TAU;
      const rm = r * (offs[i % pts] + offs[(i - 1) % pts]) * 0.5;
      ctx.quadraticCurveTo(x + Math.cos(am) * rm * 1.02, y + Math.sin(am) * rm * 1.02, px, py);
    }
  }
  ctx.closePath();
}

export function radial(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x - r * 0.15, y - r * 0.15, r * 0.05, x, y, r);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

export function smearBackground(ctx: CanvasRenderingContext2D, rng: Rng, base = "#f4ebeb", speck = "rgba(190,120,140,0.05)") {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, FIELD, FIELD);
  // tinción despareja del frotis: manchas grandes y suaves rosa / lila
  for (let i = 0; i < 46; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = 120 + rng.next() * 260;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng.next() > 0.5 ? "rgba(214,160,180,0.10)" : "rgba(190,175,215,0.08)");
    g.addColorStop(1, "rgba(214,160,180,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = speck;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 1 + rng.next() * 6, 0, TAU);
    ctx.fill();
  }
  // restos finos del plasma
  ctx.fillStyle = "rgba(150,110,160,0.18)";
  for (let i = 0; i < 900; i++) {
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.4 + rng.next() * 0.6, 0, TAU);
    ctx.fill();
  }
}

export interface RbcOpts {
  r?: number;
  pallor?: number; // 0 = esferocito sin palidez
  tone?: string;
}

export const RBC_TONES = ["#de8f97", "#e0979c", "#d8878f", "#e39a9b", "#d98d98"];

export function rbc(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng, o: RbcOpts = {}) {
  const r = (o.r ?? 17) * (0.92 + rng.next() * 0.16);
  const pallor = o.pallor ?? 0.45;
  const edge = o.tone ?? RBC_TONES[rng.int(RBC_TONES.length)];
  // la palidez central no siempre queda exactamente al centro
  const cx = x + (rng.next() - 0.5) * r * 0.12;
  const cy = y + (rng.next() - 0.5) * r * 0.12;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  blob(ctx, x, y, r, rng, 0.035, 18);
  const g = ctx.createRadialGradient(cx, cy, 0, x, y, r);
  if (pallor > 0) {
    g.addColorStop(0, "#f8e8e6");
    g.addColorStop(pallor * 0.7, "#f4d9d8");
    g.addColorStop(Math.min(0.86, pallor + 0.28), edge);
  } else {
    g.addColorStop(0, edge);
    g.addColorStop(0.7, edge);
  }
  g.addColorStop(0.93, "#cc7482");
  g.addColorStop(1, "#d98f99");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = "rgba(150,55,75,0.28)";
  ctx.stroke();
  ctx.restore();
  // halo refringente de la membrana
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(x, y, r + 1, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** Siembra eritrocitos evitando una zona central (para el leucocito/objetivo) */
export function scatterRbc(ctx: CanvasRenderingContext2D, rng: Rng, count = 900, avoid: { x: number; y: number; r: number }[] = [], o: RbcOpts = {}) {
  const placed: [number, number][] = [];
  let tries = 0;
  while (placed.length < count && tries < count * 8) {
    tries++;
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (avoid.some((a) => Math.hypot(a.x - x, a.y - y) < a.r)) continue;
    // ligera superposición permitida, como en un frotis real
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 24)) continue;
    placed.push([x, y]);
    rbc(ctx, x, y, rng, o);
  }
  return placed;
}

export function nucleusFill(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, light = false) {
  return radial(ctx, x, y, r, light
    ? [[0, "#8a6bb8"], [0.7, "#6b4c9e"], [1, "#4f3384"]]
    : [[0, "#6a46a6"], [0.6, "#4b2b86"], [1, "#331a66"]]);
}

export function granules(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, size: number, color: string, rng: Rng) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * r;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, size * (0.7 + rng.next() * 0.6), 0, TAU);
    ctx.fill();
  }
}

/** Cromatina en grumos oscuros con espacios claros (paracromatina) */
export function chromatin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rng: Rng, n = 40) {
  ctx.save();
  ctx.globalAlpha = 0.18;
  granules(ctx, x, y, r * 0.95, Math.round(n * 0.4), 3.4, "#24104d", rng);
  ctx.globalAlpha = 0.32;
  granules(ctx, x, y, r, n, 1.9, "#1d0b40", rng);
  ctx.globalAlpha = 0.22;
  granules(ctx, x, y, r * 0.85, Math.round(n * 0.5), 1.3, "#a58ad6", rng);
  ctx.restore();
}

export function cytoplasm(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rng: Rng, inner: string, outer: string) {
  blob(ctx, x, y, r, rng, 0.05, 18);
  ctx.fillStyle = radial(ctx, x, y, r, [[0, inner], [0.85, inner], [1, outer]]);
  ctx.fill();
  // textura sutil del citoplasma
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.1;
  granules(ctx, x, y, r, Math.round(r * 2.5), 1.6, "#ffffff", rng);
  granules(ctx, x, y, r, Math.round(r * 1.5), 1.2, "#5a4a8a", rng);
  ctx.restore();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(110,80,140,0.35)";
  ctx.stroke();
}

export function platelet(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng, s = 1) {
  ctx.save();
  blob(ctx, x, y, 4.5 * s, rng, 0.25, 8);
  ctx.fillStyle = "rgba(150,110,190,0.55)";
  ctx.fill();
  granules(ctx, x, y, 3 * s, 5, 1.1 * s, "#5b3a96", rng);
  ctx.restore();
}

export function sprinklePlatelets(ctx: CanvasRenderingContext2D, rng: Rng, n = 70) {
  for (let i = 0; i < n; i++) platelet(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
}

/* ------------------------------------------------------------- leucocitos */

export function neutrophil(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  cytoplasm(ctx, x, y, 30, rng, "#ecdbe8", "#d8c0d8");
  ctx.save();
  ctx.globalAlpha = 0.35;
  granules(ctx, x, y, 26, 120, 0.9, "#b58bb8", rng);
  ctx.restore();
  const lobes = 3 + rng.int(2);
  const pts: [number, number][] = [];
  for (let i = 0; i < lobes; i++) {
    const a = -2.4 + (i / (lobes - 1)) * 3.4 + (rng.next() - 0.5) * 0.3;
    pts.push([x + Math.cos(a) * 15, y + Math.sin(a) * 13]);
  }
  ctx.strokeStyle = "#3d2275";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  pts.forEach(([px, py]) => {
    blob(ctx, px, py, 7.5 + rng.next() * 1.5, rng, 0.2, 10);
    ctx.fillStyle = nucleusFill(ctx, px, py, 9);
    ctx.fill();
    chromatin(ctx, px, py, 6, rng, 10);
  });
}

export function eosinophil(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  cytoplasm(ctx, x, y, 31, rng, "#f3ddd3", "#e7c2b2");
  granules(ctx, x, y, 28, 360, 1.55, "rgba(222,104,66,0.72)", rng);
  granules(ctx, x, y, 28, 140, 1.2, "rgba(246,150,104,0.8)", rng);
  // núcleo bilobulado visible entre los gránulos
  ctx.save();
  ctx.globalAlpha = 0.88;
  for (const s of [-1, 1]) {
    const px = x + s * 10;
    blob(ctx, px, y - 2, 9.5, rng, 0.1, 12);
    ctx.fillStyle = nucleusFill(ctx, px, y, 11, true);
    ctx.fill();
    chromatin(ctx, px, y - 2, 7, rng, 14);
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.45;
  granules(ctx, x, y, 22, 60, 1.4, "rgba(222,104,66,0.8)", rng);
  ctx.restore();
}

export function basophil(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  cytoplasm(ctx, x, y, 26, rng, "#d8d0ec", "#b9aedb");
  blob(ctx, x, y, 15, rng, 0.2, 10);
  ctx.fillStyle = nucleusFill(ctx, x, y, 16, true);
  ctx.fill();
  granules(ctx, x, y, 24, 140, 2.6, "rgba(38,22,96,0.92)", rng);
}

export function lymphocyte(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng, atypical = false) {
  const r = atypical ? 34 : 21;
  cytoplasm(ctx, x, y, r, rng, atypical ? "#a7c4ea" : "#b8d2f0", "#7ea4d6");
  blob(ctx, x + (atypical ? -6 : -1), y, atypical ? 17 : 17, rng, 0.06, 14);
  ctx.fillStyle = nucleusFill(ctx, x, y, 18);
  ctx.fill();
  chromatin(ctx, x, y, 14, rng, 50);
}

export function monocyte(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  cytoplasm(ctx, x, y, 40, rng, "#c9cde2", "#a9aecd");
  // vacuolas
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 7; i++) {
    const a = rng.next() * TAU;
    const d = 22 + rng.next() * 12;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 2 + rng.next() * 2.5, 0, TAU);
    ctx.fill();
  }
  // núcleo en herradura / riñón
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 6);
  ctx.bezierCurveTo(x - 28, y - 30, x + 18, y - 30, x + 22, y - 8);
  ctx.bezierCurveTo(x + 26, y + 10, x + 10, y + 16, x + 4, y + 6);
  ctx.bezierCurveTo(x - 2, y - 4, x - 10, y + 2, x - 8, y + 14);
  ctx.bezierCurveTo(x - 14, y + 24, x - 22, y + 14, x - 24, y - 6);
  ctx.closePath();
  ctx.fillStyle = nucleusFill(ctx, x, y - 8, 28, true);
  ctx.fill();
  ctx.save();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(42,20,96,0.45)";
  ctx.stroke();
  ctx.clip();
  chromatin(ctx, x, y - 6, 30, rng, 110);
  ctx.restore();
}

export function sickle(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  const a = rng.next() * TAU;
  const len = 26 + rng.next() * 8;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.globalCompositeOperation = "multiply";
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.quadraticCurveTo(0, -20, len, 0);
  ctx.quadraticCurveTo(0, -8, -len, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -14, 0, 2);
  g.addColorStop(0, "#c8566a");
  g.addColorStop(1, "#b8445a");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

export function crenatedRing(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  // anillo de Plasmodium dentro de un eritrocito
  rbc(ctx, x, y, rng);
  const a = rng.next() * TAU;
  const rx = x + Math.cos(a) * 5;
  const ry = y + Math.sin(a) * 5;
  ctx.strokeStyle = "rgba(70,90,170,0.95)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(rx, ry, 5.5, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = "#7a1638";
  ctx.beginPath();
  ctx.arc(rx + Math.cos(a) * 5.5, ry + Math.sin(a) * 5.5, 2.1, 0, TAU);
  ctx.fill();
}

export function gametocyte(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng.next() * TAU);
  ctx.beginPath();
  ctx.moveTo(-30, 4);
  ctx.quadraticCurveTo(0, -22, 30, 4);
  ctx.quadraticCurveTo(0, -6, -30, 4);
  ctx.fillStyle = "#8f7dc4";
  ctx.fill();
  ctx.fillStyle = "rgba(60,30,40,0.8)";
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.arc(-6 + rng.next() * 12, -6 + rng.next() * 4, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ----------------------------------------------------------------- orina */

export function urineBackground(ctx: CanvasRenderingContext2D, rng: Rng) {
  ctx.fillStyle = "#eef0ea";
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(120,120,100,${0.03 + rng.next() * 0.05})`;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 1 + rng.next() * 3, 0, TAU);
    ctx.fill();
  }
  // algunas células epiteliales escamosas de fondo
  for (let i = 0; i < 6; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (Math.hypot(x - C, y - C) < 260) continue;
    blob(ctx, x, y, 55 + rng.next() * 25, rng, 0.25, 9);
    ctx.fillStyle = "rgba(200,205,190,0.35)";
    ctx.fill();
    ctx.strokeStyle = "rgba(120,125,110,0.35)";
    ctx.stroke();
    ctx.fillStyle = "rgba(110,115,100,0.5)";
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, TAU);
    ctx.fill();
  }
}

export function oxalate(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rng.next() - 0.5) * 0.6);
  ctx.beginPath();
  ctx.rect(-s, -s, 2 * s, 2 * s);
  ctx.fillStyle = "rgba(250,252,255,0.85)";
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "rgba(60,70,80,0.75)";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s, -s);
  ctx.lineTo(s, s);
  ctx.moveTo(s, -s);
  ctx.lineTo(-s, s);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = "rgba(60,70,80,0.6)";
  ctx.stroke();
  ctx.restore();
}

export function yeast(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  const a = rng.next() * TAU;
  const draw = (px: number, py: number, rx: number, ry: number) => {
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, a, 0, TAU);
    ctx.fillStyle = "rgba(225,232,215,0.9)";
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "rgba(80,95,70,0.8)";
    ctx.stroke();
  };
  draw(x, y, 7, 5);
  if (rng.next() > 0.35) draw(x + Math.cos(a) * 10, y + Math.sin(a) * 10, 4, 3); // gemación
}


/** Zona a evitar alrededor del centro (para no tapar el objetivo) */
export const center = (r: number) => [{ x: C, y: C, r }];
