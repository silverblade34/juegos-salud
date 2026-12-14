import type { Rng } from "@/core/rng";
import type { Specimen } from "./types";
import { FIELD, C, TAU, blob, radial, granules, rbc } from "./primitives";

/* ==========================================================================
 * Helpers locales de histología (H&E). Algunos se exportan para citologia.ts.
 * ========================================================================== */

type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];
export interface Circ { x: number; y: number; r: number }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mezcla dos colores hex y devuelve rgba */
export function mix(a: string, b: string, t: number, alpha = 1) {
  const A = hexRgb(a);
  const B = hexRgb(b);
  const c = A.map((v, i) => Math.round(lerp(v, B[i], t)));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

/** Mancha suave (degradado radial) de un color "r,g,b" */
export function soft(ctx: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Fondo de tejido H&E: color base, tinción despareja y grano fino */
export function tissueBackground(ctx: Ctx, rng: Rng, base = "#f2c9dc", tints: string[] = ["215,122,166", "140,110,190", "255,255,255"], n = 55) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < n; i++) {
    soft(ctx, rng.next() * FIELD, rng.next() * FIELD, 100 + rng.next() * 300, rng.pick(tints), 0.06 + rng.next() * 0.07);
  }
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rng.next() > 0.5 ? "rgba(120,60,110,0.05)" : "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.6 + rng.next() * 2.4, 0, TAU);
    ctx.fill();
  }
}

/** Capa final: tinción irregular y grano, unifica el aspecto fotográfico */
export function finish(ctx: Ctx, rng: Rng, rgbA = "190,110,160", rgbB = "120,100,170") {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  for (let i = 0; i < 26; i++) soft(ctx, rng.next() * FIELD, rng.next() * FIELD, 150 + rng.next() * 320, rng.next() > 0.5 ? rgbA : rgbB, 0.05);
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 14; i++) soft(ctx, rng.next() * FIELD, rng.next() * FIELD, 120 + rng.next() * 260, "255,255,255", 0.06);
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 3000; i++) {
    ctx.fillStyle = rng.next() > 0.5 ? "rgba(60,30,70,0.045)" : "rgba(255,255,255,0.06)";
    ctx.fillRect(rng.next() * FIELD, rng.next() * FIELD, 1.2, 1.2);
  }
  ctx.restore();
}

export interface NucOpts { tone?: number; nucleolus?: boolean; wob?: number; alpha?: number }

/** Núcleo con hematoxilina: elipse con textura de cromatina. tone 0 = vesicular, 1 = denso */
export function hNuc(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot: number, rng: Rng, o: NucOpts = {}) {
  const tone = o.tone ?? 0.5 + rng.next() * 0.3;
  const inner = mix("#9a88c8", "#46337f", tone);
  const outer = mix("#5a4a9e", "#2b1d62", tone);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, ry / rx);
  ctx.globalAlpha = o.alpha ?? 0.92;
  blob(ctx, 0, 0, rx, rng, o.wob ?? 0.06, 12);
  ctx.fillStyle = radial(ctx, 0, 0, rx, [[0, inner], [0.7, inner], [1, outer]]);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(35,20,80,0.5)";
  ctx.stroke();
  ctx.clip();
  const n = Math.round(6 + rx * rx * 0.12);
  ctx.globalAlpha = 0.3 + tone * 0.3;
  granules(ctx, 0, 0, rx, n, Math.max(0.8, rx * 0.09), "#1e0f45", rng);
  ctx.globalAlpha = 0.22;
  granules(ctx, 0, 0, rx * 0.9, Math.round(n * 0.5), Math.max(0.7, rx * 0.07), "#c8b8ee", rng);
  if (o.nucleolus) {
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "#3a1f6e";
    ctx.beginPath();
    ctx.arc((rng.next() - 0.5) * rx * 0.4, (rng.next() - 0.5) * rx * 0.4, Math.max(1.4, rx * 0.17), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------------------------------------------------------- geometría */

function clipHalf(poly: Pt[], px: number, py: number, dx: number, dy: number, c: number): Pt[] {
  const out: Pt[] = [];
  const f = (p: Pt) => (p[0] - px) * dx + (p[1] - py) * dy - c;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa <= 0) out.push(a);
    if (fa <= 0 !== fb <= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Celdas de Voronoi (una por punto), limitadas a un cuadrado de semilado maxR */
export function voronoi(pts: Pt[], maxR: number): Pt[][] {
  const grid = new Map<string, number[]>();
  const key = (gx: number, gy: number) => `${gx},${gy}`;
  pts.forEach(([x, y], i) => {
    const k = key(Math.floor(x / maxR), Math.floor(y / maxR));
    const arr = grid.get(k);
    if (arr) arr.push(i);
    else grid.set(k, [i]);
  });
  return pts.map(([x, y], i) => {
    let poly: Pt[] = [[x - maxR, y - maxR], [x + maxR, y - maxR], [x + maxR, y + maxR], [x - maxR, y + maxR]];
    const gx = Math.floor(x / maxR);
    const gy = Math.floor(y / maxR);
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++) {
        for (const j of grid.get(key(gx + dx, gy + dy)) ?? []) {
          if (j === i) continue;
          const ddx = pts[j][0] - x;
          const ddy = pts[j][1] - y;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 === 0 || d2 > 4 * maxR * maxR) continue;
          poly = clipHalf(poly, x, y, ddx, ddy, d2 / 2);
          if (poly.length < 3) return poly;
        }
      }
    return poly;
  });
}

export function centroid(poly: Pt[]): Pt {
  let x = 0;
  let y = 0;
  poly.forEach((p) => {
    x += p[0];
    y += p[1];
  });
  return [x / poly.length, y / poly.length];
}

/** Acerca cada vértice al centroide una distancia d (aprox. un "inset") */
export function shrink(poly: Pt[], d: number): Pt[] {
  const [cx, cy] = centroid(poly);
  return poly.map(([x, y]) => {
    const L = Math.hypot(x - cx, y - cy) || 1;
    const k = Math.max(0.1, (L - d) / L);
    return [cx + (x - cx) * k, cy + (y - cy) * k];
  });
}

/** Traza un polígono con esquinas redondeadas (t = fracción de arista que se redondea) */
export function roundPoly(ctx: Ctx, poly: Pt[], t = 0.3) {
  const n = poly.length;
  ctx.beginPath();
  let first: Pt = [0, 0];
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const p1: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const p2: Pt = [a[0] + (b[0] - a[0]) * (1 - t), a[1] + (b[1] - a[1]) * (1 - t)];
    if (i === 0) {
      ctx.moveTo(p1[0], p1[1]);
      first = p1;
    } else ctx.quadraticCurveTo(a[0], a[1], p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
  }
  ctx.quadraticCurveTo(poly[0][0], poly[0][1], first[0], first[1]);
  ctx.closePath();
}

export function pointInPoly(x: number, y: number, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Rejilla con desfase hexagonal y jitter */
export function jgrid(rng: Rng, sx: number, sy: number, jit: number, x0 = -40, y0 = -40, x1 = FIELD + 40, y1 = FIELD + 40): Pt[] {
  const out: Pt[] = [];
  let row = 0;
  for (let y = y0; y < y1; y += sy, row++) {
    for (let x = x0 + (row % 2 ? sx / 2 : 0); x < x1; x += sx) {
      out.push([x + (rng.next() - 0.5) * 2 * jit, y + (rng.next() - 0.5) * 2 * jit]);
    }
  }
  return out;
}

/** Empaque de círculos: primero grandes, luego más pequeños para rellenar huecos */
export function packCircles(rng: Rng, fixed: Circ[], n: number, rmin: number, rmax: number, gap: number, pad = 60): Circ[] {
  const out = [...fixed];
  let tries = 0;
  while (out.length < n + fixed.length && tries < n * 80) {
    tries++;
    const r = Math.max(rmin * 0.85, lerp(rmax, rmin, Math.min(1, tries / (n * 25))) * (0.85 + rng.next() * 0.3));
    const x = -pad + rng.next() * (FIELD + pad * 2);
    const y = -pad + rng.next() * (FIELD + pad * 2);
    if (out.some((c) => Math.hypot(c.x - x, c.y - y) < c.r + r + gap)) continue;
    out.push({ x, y, r });
  }
  return out;
}

/** Offsets de un contorno orgánico reutilizable para capas concéntricas */
export function wob(rng: Rng, n = 16, w = 0.1) {
  return Array.from({ length: n }, () => 1 + (rng.next() - 0.5) * 2 * w);
}

export function shapePoint(x: number, y: number, r: number, offs: number[], a: number, rot = 0, ecc = 1): Pt {
  const n = offs.length;
  const f = ((((a / TAU) % 1) + 1) % 1) * n;
  const i = Math.floor(f);
  const k = lerp(offs[i % n], offs[(i + 1) % n], f - i);
  const lx = Math.cos(a) * r * k * ecc;
  const ly = Math.sin(a) * r * k;
  return [x + lx * Math.cos(rot) - ly * Math.sin(rot), y + lx * Math.sin(rot) + ly * Math.cos(rot)];
}

export function shapePath(ctx: Ctx, x: number, y: number, r: number, offs: number[], rot = 0, ecc = 1) {
  const n = offs.length;
  const P = offs.map((_, i) => shapePoint(x, y, r, offs, (i / n) * TAU, rot, ecc));
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  ctx.beginPath();
  const m0 = mid(P[n - 1], P[0]);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(P[i], P[(i + 1) % n]);
    ctx.quadraticCurveTo(P[i][0], P[i][1], m[0], m[1]);
  }
  ctx.closePath();
}

interface Sample { x: number; y: number; tx: number; ty: number }

/** Muestrea una polilínea cada `step` px (con tangente unitaria) */
export function samplePath(pts: Pt[], step: number, offset = 0): Sample[] {
  const out: Sample[] = [];
  let dist = offset;
  let traveled = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const L = Math.hypot(bx - ax, by - ay);
    if (L === 0) continue;
    const tx = (bx - ax) / L;
    const ty = (by - ay) / L;
    while (dist <= traveled + L) {
      const u = dist - traveled;
      out.push({ x: ax + tx * u, y: ay + ty * u, tx, ty });
      dist += step;
    }
    traveled += L;
  }
  return out;
}

/** Fibras onduladas (colágeno, neuropilo) */
export function fibers(ctx: Ctx, rng: Rng, n: number, area: [number, number, number, number], o: { color: string; ang: number; spread: number; len: number; w: number; amp?: number }) {
  ctx.save();
  ctx.strokeStyle = o.color;
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = lerp(area[0], area[2], rng.next());
    const y = lerp(area[1], area[3], rng.next());
    const a = o.ang + (rng.next() - 0.5) * o.spread;
    const L = o.len * (0.6 + rng.next() * 0.8);
    const amp = (o.amp ?? 4) * (0.5 + rng.next());
    const ph = rng.next() * TAU;
    ctx.lineWidth = o.w * (0.6 + rng.next() * 0.8);
    ctx.beginPath();
    for (let s = 0; s <= 8; s++) {
      const u = (s / 8 - 0.5) * L;
      const v = Math.sin((s / 8) * TAU + ph) * amp;
      const px = x + Math.cos(a) * u - Math.sin(a) * v;
      const py = y + Math.sin(a) * u + Math.cos(a) * v;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Capilar o vaso pequeño en corte transversal con eritrocitos */
function vessel(ctx: Ctx, x: number, y: number, r: number, rng: Rng, wall = 3, wallColor = "rgba(206,110,155,0.8)") {
  ctx.save();
  blob(ctx, x, y, r + wall, rng, 0.1, 12);
  ctx.fillStyle = wallColor;
  ctx.fill();
  blob(ctx, x, y, r, rng, 0.12, 12);
  ctx.fillStyle = "#fbf2f6";
  ctx.fill();
  ctx.restore();
  const n = Math.min(12, Math.round((r * r) / 140));
  for (let i = 0; i < n; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * Math.max(0, r - 7);
    rbc(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, rng, { r: 7, pallor: 0.2 });
  }
  const a = rng.next() * TAU;
  hNuc(ctx, x + Math.cos(a) * (r + wall * 0.4), y + Math.sin(a) * (r + wall * 0.4), Math.min(10, 4 + r * 0.4), 2.6, a + Math.PI / 2, rng, { tone: 0.85 });
}

function bandPath(ctx: Ctx, f1: (x: number) => number, f2: (x: number) => number) {
  ctx.beginPath();
  ctx.moveTo(-20, f1(-20));
  for (let x = -20; x <= FIELD + 20; x += 8) ctx.lineTo(x, f1(x));
  for (let x = FIELD + 20; x >= -20; x -= 8) ctx.lineTo(x, f2(x));
  ctx.closePath();
}

const inField = (x: number, y: number, pad = 60) => x > -pad && y > -pad && x < FIELD + pad && y < FIELD + pad;

/* ==========================================================================
 * 1. Epitelio plano estratificado
 * ========================================================================== */

function drawEpitelioPlano(ctx: Ctx, rng: Rng) {
  const p1 = rng.next() * TAU;
  const p2 = rng.next() * TAU;
  const top = (x: number) => 230 + 22 * Math.sin(x / 190 + p1) + 8 * Math.sin(x / 53 + p2);
  const basal = (x: number) => 1150 - 190 * Math.pow(Math.max(0, Math.sin(x / 120 + p2)), 3) + 14 * Math.sin(x / 37 + p1);

  // lámina propia (tejido conectivo)
  tissueBackground(ctx, rng, "#f0c4d8");
  fibers(ctx, rng, 900, [0, 900, FIELD, FIELD], { color: "rgba(214,118,160,0.35)", ang: 0, spread: 1.4, len: 120, w: 2.2, amp: 6 });
  for (let i = 0; i < 160; i++) {
    const x = rng.next() * FIELD;
    const y = 900 + rng.next() * 700;
    if (y < basal(x) + 12) continue;
    hNuc(ctx, x, y, 9 + rng.next() * 5, 2.8, (rng.next() - 0.5) * 0.8, rng, { tone: 0.8 });
  }
  for (let i = 0; i < 26; i++) {
    const x = rng.next() * FIELD;
    const y = basal(x) + 35 + rng.next() * 260;
    if (y < FIELD - 10) vessel(ctx, x, y, 11 + rng.next() * 8, rng);
  }

  // luz
  ctx.beginPath();
  ctx.moveTo(-20, -20);
  for (let x = -20; x <= FIELD + 20; x += 8) ctx.lineTo(x, top(x));
  ctx.lineTo(FIELD + 20, -20);
  ctx.closePath();
  ctx.fillStyle = "#faf3f7";
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const x = rng.next() * FIELD;
    const y = 40 + rng.next() * 140;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rng.next() - 0.5) * 0.4);
    ctx.scale(1, 0.22);
    blob(ctx, 0, 0, 60 + rng.next() * 30, rng, 0.15, 10);
    ctx.fillStyle = "rgba(232,150,190,0.5)";
    ctx.fill();
    ctx.restore();
  }

  // células epiteliales: filas que se aplanan hacia la superficie
  const pts: Pt[] = [];
  const meta: { v: number; rot: number }[] = [];
  let v = 0.012;
  while (v < 0.9) {
    const w = v < 0.3 ? lerp(110, 52, v / 0.3) : lerp(52, 40, (v - 0.3) / 0.6);
    const h = v < 0.3 ? lerp(16, 44, v / 0.3) : lerp(44, 36, (v - 0.3) / 0.6);
    for (let x = -60 + rng.next() * w; x < FIELD + 60; x += w * (0.85 + rng.next() * 0.3)) {
      const xx = x + (rng.next() - 0.5) * w * 0.25;
      const vv = v + ((rng.next() - 0.5) * h) / 1800;
      const slope = Math.atan2(top(xx + 4) - top(xx - 4), 8);
      pts.push([xx, top(xx) + vv * (basal(xx) - top(xx))]);
      meta.push({ v: vv, rot: slope });
    }
    v += h / 880;
  }
  const bpts: Pt[] = [];
  for (let x = -40; x <= FIELD + 40; x += 6) bpts.push([x, basal(x)]);
  samplePath(bpts, 25).forEach((s) => {
    const nx = s.ty;
    const ny = -s.tx;
    pts.push([s.x + nx * 17, s.y + ny * 17]);
    meta.push({ v: 1, rot: Math.atan2(ny, nx) });
  });
  const polys = voronoi(pts, 70);

  ctx.save();
  bandPath(ctx, top, basal);
  ctx.fillStyle = "#efc3d6";
  ctx.fill();
  ctx.clip();
  polys.forEach((poly, i) => {
    if (poly.length < 3) return;
    const vv = meta[i].v;
    const pp = shrink(poly, 1.2);
    roundPoly(ctx, pp, 0.25);
    ctx.fillStyle = vv < 0.18 ? mix("#e599bd", "#eeb4ce", rng.next()) : vv > 0.9 ? mix("#d4aed6", "#dcb6d8", rng.next()) : mix("#f1c6d9", "#ebbcd3", rng.next());
    ctx.fill();
    // espacios intercelulares claros (puentes) y membrana
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,240,248,0.45)";
    ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "rgba(160,80,130,0.35)";
    ctx.stroke();
  });
  pts.forEach(([x, y], i) => {
    const { v: vv, rot } = meta[i];
    if (vv < 0.18) {
      if (rng.next() < 0.2) return; // escamas anucleadas
      hNuc(ctx, x, y, 11 + rng.next() * 3, 2.6 + vv * 12, rot, rng, { tone: 0.9 });
    } else if (vv > 0.9) {
      hNuc(ctx, x, y, 10, 6, rot, rng, { tone: 0.78 });
    } else {
      const r = 9 + rng.next() * 2;
      hNuc(ctx, x, y, r, r * (0.85 + rng.next() * 0.1), rng.next() * TAU, rng, { tone: 0.3, nucleolus: rng.next() < 0.6 });
    }
  });
  ctx.restore();

  // membrana basal
  ctx.beginPath();
  bpts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(200,90,150,0.55)";
  ctx.stroke();
  finish(ctx, rng);
}

/* ==========================================================================
 * 2. Epitelio cilíndrico simple con células caliciformes (vellosidad)
 * ========================================================================== */

function gobletCell(ctx: Ctx, s: Sample, rng: Rng, depth = 100) {
  const nx = s.ty;
  const ny = -s.tx;
  const P = (d: number, w: number): Pt => [s.x - nx * d + s.tx * w, s.y - ny * d + s.ty * w];
  const pts: Pt[] = [P(0, -9), P(30, -16), P(depth * 0.6, -12), P(depth * 0.85, -4), P(depth * 0.85, 4), P(depth * 0.6, 12), P(30, 16), P(0, 9)];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const m: Pt = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  ctx.closePath();
  ctx.fillStyle = "#eef0f6";
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(120,110,160,0.5)";
  ctx.stroke();
  ctx.clip();
  const c = P(depth * 0.35, 0);
  ctx.globalAlpha = 0.5;
  granules(ctx, c[0], c[1], depth * 0.45, 40, 2.2, "rgba(170,180,215,0.7)", rng);
  granules(ctx, c[0], c[1], depth * 0.45, 30, 1.6, "#ffffff", rng);
  ctx.restore();
  const nn = P(depth * 0.9, 0);
  hNuc(ctx, nn[0], nn[1], 8, 4.5, Math.atan2(s.ty, s.tx), rng, { tone: 0.9 });
}

function drawIntestino(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f8eef3", ["230,180,205", "200,200,230", "255,255,255"], 30);
  fibers(ctx, rng, 30, [0, 0, FIELD, FIELD], { color: "rgba(160,170,210,0.16)", ang: Math.PI / 2, spread: 1.2, len: 260, w: 10, amp: 20 });

  const villi = [
    { xc: C, tip: 120 + rng.next() * 50 },
    { xc: C - 560 - rng.next() * 30, tip: 40 + rng.next() * 160 },
    { xc: C + 560 + rng.next() * 30, tip: 60 + rng.next() * 160 }
  ];
  villi.forEach((vl) => {
    const hw = 175 + rng.next() * 25;
    const ph = rng.next() * TAU;
    const sx = (y: number) => 26 * Math.sin(y / 240 + ph);
    const yT = vl.tip + hw;
    const outline: Pt[] = [];
    for (let y = FIELD + 80; y > yT; y -= 6) outline.push([vl.xc - hw + sx(y), y]);
    for (let a = Math.PI; a <= TAU + 1e-6; a += 0.04) outline.push([vl.xc + sx(yT) + hw * Math.cos(a), yT + hw * Math.sin(a)]);
    for (let y = yT; y < FIELD + 80; y += 6) outline.push([vl.xc + hw + sx(y), y]);

    // lámina propia
    ctx.save();
    ctx.beginPath();
    outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = "#ebc6db";
    ctx.fill();
    ctx.clip();
    fibers(ctx, rng, 160, [vl.xc - hw, vl.tip, vl.xc + hw, FIELD], { color: "rgba(205,130,175,0.25)", ang: Math.PI / 2, spread: 1.5, len: 60, w: 1.4 });
    // vaso quilífero central y músculo liso
    ctx.beginPath();
    for (let y = yT - hw * 0.5; y < FIELD + 80; y += 10) {
      const x = vl.xc + sx(y);
      if (y === yT - hw * 0.5) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineCap = "round";
    ctx.lineWidth = 16;
    ctx.strokeStyle = "#fbf4f8";
    ctx.stroke();
    for (let y = yT; y < FIELD; y += 70 + rng.next() * 60) {
      hNuc(ctx, vl.xc + sx(y) + (rng.next() > 0.5 ? 9 : -9), y, 11, 2.6, Math.PI / 2, rng, { tone: 0.85 });
      hNuc(ctx, vl.xc + sx(y) + (rng.next() > 0.5 ? 30 : -30), y + 30, 16, 3.2, Math.PI / 2 + (rng.next() - 0.5) * 0.2, rng, { tone: 0.6 });
    }
    // células libres (linfocitos, plasmocitos)
    for (let i = 0; i < 260; i++) {
      const x = vl.xc - hw + rng.next() * hw * 2;
      const y = vl.tip + rng.next() * (FIELD - vl.tip);
      hNuc(ctx, x, y, 5.5 + rng.next() * 2, 5 + rng.next() * 1.5, rng.next() * TAU, rng, { tone: 0.85 });
    }
    for (let i = 0; i < 10; i++) {
      const side = rng.next() > 0.5 ? 1 : -1;
      const y = yT + rng.next() * (FIELD - yT);
      vessel(ctx, vl.xc + sx(y) + side * (hw - 125), y, 8 + rng.next() * 4, rng, 2);
    }
    ctx.restore();

    // epitelio
    const samples = samplePath(outline, 24).filter((s) => s.y < FIELD + 60);
    let prevGoblet = false;
    const goblets: Sample[] = [];
    samples.forEach((s) => {
      const nx = s.ty;
      const ny = -s.tx;
      const goblet = !prevGoblet && rng.next() < 0.17;
      prevGoblet = goblet;
      const quad: Pt[] = [
        [s.x - s.tx * 12.5, s.y - s.ty * 12.5],
        [s.x + s.tx * 12.5, s.y + s.ty * 12.5],
        [s.x + s.tx * 11 - nx * 104, s.y + s.ty * 11 - ny * 104],
        [s.x - s.tx * 11 - nx * 104, s.y - s.ty * 11 - ny * 104]
      ];
      ctx.beginPath();
      quad.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = mix("#e39cbe", "#eab0ca", rng.next());
      ctx.fill();
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = "rgba(170,80,130,0.28)";
      ctx.stroke();
      if (goblet) goblets.push(s);
      else {
        const d = 66 + rng.next() * 16;
        hNuc(ctx, s.x - nx * d, s.y - ny * d, 15 + rng.next() * 3, 5, Math.atan2(ny, nx), rng, { tone: 0.6, wob: 0.08 });
        if (rng.next() < 0.04) hNuc(ctx, s.x - nx * 90, s.y - ny * 90, 6, 6, 0, rng, { tone: 0.95 });
      }
    });
    goblets.forEach((s) => gobletCell(ctx, s, rng));
    // ribete en cepillo
    ctx.beginPath();
    samples.forEach((s, i) => (i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y)));
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(205,100,150,0.55)";
    ctx.stroke();
    // membrana basal
    ctx.beginPath();
    samples.forEach((s, i) => {
      const x = s.x - s.ty * 106;
      const y = s.y + s.tx * 106;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "rgba(190,90,140,0.4)";
    ctx.stroke();
  });
  finish(ctx, rng);
}

/* ==========================================================================
 * 3. Epitelio pseudoestratificado cilíndrico ciliado (tráquea)
 * ========================================================================== */

function chondroLacuna(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.fillStyle = "#f7eef6";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(90,50,130,0.5)";
  ctx.stroke();
  const ox = (rng.next() - 0.5) * rx * 0.3;
  ctx.beginPath();
  ctx.ellipse(ox, 0, rx * 0.72, ry * 0.7, 0, 0, TAU);
  ctx.fillStyle = "rgba(212,160,205,0.9)";
  ctx.fill();
  ctx.restore();
  hNuc(ctx, x, y, Math.min(rx, ry) * 0.45, Math.min(rx, ry) * 0.42, 0, rng, { tone: 0.7 });
}

function drawRespiratorio(ctx: Ctx, rng: Rng) {
  const ph = rng.next() * TAU;
  const surf = (x: number) => C - 120 + 22 * Math.sin(x / 260 + ph) + 6 * Math.sin(x / 70);
  const H = 220;
  const bm = (x: number) => surf(x) + H;

  // lámina propia
  tissueBackground(ctx, rng, "#f0cddc");
  fibers(ctx, rng, 600, [0, C, FIELD, FIELD], { color: "rgba(214,120,165,0.3)", ang: 0, spread: 1.6, len: 90, w: 1.8, amp: 5 });
  for (let i = 0; i < 180; i++) {
    const x = rng.next() * FIELD;
    const y = C + 120 + rng.next() * 700;
    if (y < bm(x) + 15) continue;
    if (rng.next() < 0.5) hNuc(ctx, x, y, 10, 2.8, (rng.next() - 0.5) * 0.8, rng, { tone: 0.8 });
    else hNuc(ctx, x, y, 5.5, 5, 0, rng, { tone: 0.9 });
  }
  for (let i = 0; i < 14; i++) {
    const x = rng.next() * FIELD;
    const y = bm(x) + 40 + rng.next() * 150;
    vessel(ctx, x, y, 9 + rng.next() * 8, rng);
  }
  // glándulas seromucosas
  for (let g = 0; g < 3; g++) {
    const gx = 200 + g * 560 + (rng.next() - 0.5) * 160;
    const gy = 1180 + rng.next() * 90;
    for (let k = 0; k < 11; k++) {
      const x = gx + (rng.next() - 0.5) * 240;
      const y = gy + (rng.next() - 0.5) * 140;
      const r = 26 + rng.next() * 16;
      const mucous = rng.next() < 0.5;
      blob(ctx, x, y, r, rng, 0.12, 12);
      ctx.fillStyle = mucous ? "#e7e4f0" : "#c98fbf";
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(150,80,140,0.5)";
      ctx.stroke();
      if (mucous) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        granules(ctx, x, y, r * 0.8, 30, 2, "rgba(170,175,215,0.8)", rng);
        ctx.restore();
      }
      const n = 7 + rng.int(3);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU + rng.next() * 0.3;
        const d = mucous ? r - 5 : r * 0.62;
        hNuc(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, mucous ? 6 : 5, mucous ? 2.4 : 4.6, a + Math.PI / 2, rng, { tone: mucous ? 0.9 : 0.6 });
      }
    }
  }
  // cartílago hialino al fondo
  const cart = (x: number) => 1450 + 30 * Math.sin(x / 300 + ph);
  bandPath(ctx, cart, () => FIELD + 40);
  ctx.fillStyle = "#d6c0dd";
  ctx.fill();
  for (let x = 20; x < FIELD; x += 60 + rng.next() * 40) {
    const y = cart(x) + 50 + rng.next() * 80;
    if (y < FIELD + 20) chondroLacuna(ctx, x, y, 13, 9, rng.next() * 0.6 - 0.3, rng);
  }

  // luz con moco
  ctx.beginPath();
  ctx.moveTo(-20, -20);
  for (let x = -20; x <= FIELD + 20; x += 8) ctx.lineTo(x, surf(x) - 32);
  ctx.lineTo(FIELD + 20, -20);
  ctx.closePath();
  ctx.fillStyle = "#faf4f7";
  ctx.fill();
  fibers(ctx, rng, 18, [0, 100, FIELD, C - 250], { color: "rgba(160,170,210,0.22)", ang: 0, spread: 0.5, len: 320, w: 9, amp: 18 });

  // epitelio
  bandPath(ctx, surf, bm);
  ctx.fillStyle = "#eab3cc";
  ctx.fill();
  const goblets: Sample[] = [];
  let prevG = false;
  for (let x = -20; x < FIELD + 20; x += 20 + rng.next() * 4) {
    const goblet: boolean = !prevG && rng.next() < 0.14;
    prevG = goblet;
    ctx.beginPath();
    ctx.moveTo(x, surf(x));
    ctx.quadraticCurveTo(x + (rng.next() - 0.5) * 8, surf(x) + H / 2, x + (rng.next() - 0.5) * 6, bm(x));
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(170,90,140,0.22)";
    ctx.stroke();
    if (goblet) {
      goblets.push({ x: x + 10, y: surf(x + 10), tx: 1, ty: 0 });
    } else {
      // cilios
      const lean = 7 * Math.sin(x / 200 + ph);
      ctx.strokeStyle = "rgba(195,115,160,0.6)";
      ctx.lineWidth = 1.1;
      for (let k = 0; k < 8; k++) {
        const cx = x + k * 2.5 + rng.next();
        const cy = surf(cx);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(cx + lean * 0.3, cy - 16, cx + lean + (rng.next() - 0.5) * 3, cy - 30 - rng.next() * 4);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x, surf(x));
      ctx.lineTo(x + 20, surf(x + 20));
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "rgba(130,50,100,0.55)";
      ctx.stroke();
      hNuc(ctx, x + 10, surf(x) + 75 + rng.next() * 70, 13, 5.5, Math.PI / 2 + (rng.next() - 0.5) * 0.2, rng, { tone: 0.55 });
    }
    if (rng.next() < 0.6) hNuc(ctx, x + 6 + rng.next() * 8, bm(x) - 13 - rng.next() * 6, 6.5, 6, 0, rng, { tone: 0.85 });
    if (rng.next() < 0.3) hNuc(ctx, x + 10, surf(x) + 150 + rng.next() * 25, 9, 5.5, Math.PI / 2, rng, { tone: 0.7 });
  }
  goblets.forEach((s) => gobletCell(ctx, s, rng, 115));
  // membrana basal gruesa
  ctx.beginPath();
  for (let x = -20; x <= FIELD + 20; x += 8) {
    if (x === -20) ctx.moveTo(x, bm(x) + 4);
    else ctx.lineTo(x, bm(x) + 4);
  }
  ctx.lineWidth = 9;
  ctx.strokeStyle = "rgba(226,140,180,0.85)";
  ctx.stroke();
  finish(ctx, rng);
}

/* ==========================================================================
 * 4. Cartílago hialino
 * ========================================================================== */

function drawCartilago(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#dcc6df", ["150,110,190", "200,140,190", "255,255,255"]);
  const ph = rng.next() * TAU;
  const pc = (x: number) => 150 + 25 * Math.sin(x / 300 + ph);
  // pericondrio
  bandPath(ctx, () => -40, pc);
  ctx.fillStyle = "#e8adc8";
  ctx.fill();
  fibers(ctx, rng, 260, [0, 0, FIELD, 160], { color: "rgba(205,100,150,0.35)", ang: 0, spread: 0.2, len: 160, w: 2, amp: 3 });
  for (let i = 0; i < 70; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * (pc(x) - 10);
    hNuc(ctx, x, y, 13 + rng.next() * 5, 3, (rng.next() - 0.5) * 0.2, rng, { tone: 0.85 });
  }
  const groups: Pt[] = jgrid(rng, 150, 135, 40, -40, 140).filter(([x, y]) => y > pc(x) + 40 && Math.hypot(x - C, y - C) > 130);
  groups.push([C, C]);
  groups.forEach(([gx, gy]) => {
    const isCenter = gx === C && gy === C;
    if (gy < pc(gx) + 150 && !isCenter) {
      soft(ctx, gx, gy, 40, "110,70,150", 0.18);
      chondroLacuna(ctx, gx, gy, 20, 8, (rng.next() - 0.5) * 0.3, rng);
      return;
    }
    const k = isCenter ? 4 : rng.pick([1, 2, 2, 3, 4, 4]);
    const a = rng.next() * TAU;
    const sep = 30;
    let offs: Pt[];
    if (k === 1) offs = [[0, 0]];
    else if (k === 2) offs = [[-sep / 2, 0], [sep / 2, 0]];
    else if (k === 3) offs = [[-sep / 2, -sep / 3], [sep / 2, -sep / 3], [0, sep / 2]];
    else offs = rng.next() < 0.7 ? [[-sep / 2, -sep / 2], [sep / 2, -sep / 2], [-sep / 2, sep / 2], [sep / 2, sep / 2]] : [[-1.5 * sep, 0], [-sep / 2, 0], [sep / 2, 0], [1.5 * sep, 0]];
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    soft(ctx, gx, gy, 60 + k * 8, "120,80,165", 0.28);
    ctx.restore();
    offs.forEach(([ox, oy]) => {
      const x = gx + ox * Math.cos(a) - oy * Math.sin(a);
      const y = gy + ox * Math.sin(a) + oy * Math.cos(a);
      chondroLacuna(ctx, x, y, 13 + rng.next() * 3, 10 + rng.next() * 3, a + (rng.next() - 0.5) * 0.5, rng);
    });
  });
  finish(ctx, rng, "170,120,190", "120,100,170");
}

/* ==========================================================================
 * 5. Hueso compacto (corte desgastado)
 * ========================================================================== */

function boneLacuna(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = "rgba(60,45,35,0.5)";
  ctx.lineWidth = 0.8;
  const n = 6 + rng.int(5);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const a = side * Math.PI / 2 + (rng.next() - 0.5) * 1.1;
    const L = 8 + rng.next() * 14;
    const sx = (rng.next() - 0.5) * 9;
    ctx.beginPath();
    ctx.moveTo(sx, side * 2);
    ctx.quadraticCurveTo(sx + Math.cos(a) * L * 0.5 + (rng.next() - 0.5) * 4, side * 2 + Math.sin(a) * L * 0.5, sx + Math.cos(a) * L, side * 2 + Math.sin(a) * L);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 7 + rng.next() * 2, 2.8 + rng.next(), 0, 0, TAU);
  ctx.fillStyle = "#3d3028";
  ctx.fill();
  ctx.restore();
}

function osteon(ctx: Ctx, o: Circ, rng: Rng) {
  const offs = wob(rng, 18, 0.05);
  shapePath(ctx, o.x, o.y, o.r, offs);
  ctx.fillStyle = "#ece3d3";
  ctx.fill();
  const rc = 20 + rng.next() * 14;
  let k = 0;
  for (let rr = rc + 8; rr < o.r - 4; rr += 8 + rng.next() * 5, k++) {
    shapePath(ctx, o.x + (rng.next() - 0.5) * 3, o.y + (rng.next() - 0.5) * 3, rr, offs);
    ctx.lineWidth = k % 2 ? 2.4 : 1.3;
    ctx.strokeStyle = k % 2 ? "rgba(255,250,240,0.35)" : "rgba(130,100,70,0.28)";
    ctx.stroke();
  }
  shapePath(ctx, o.x, o.y, o.r, offs);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "rgba(110,80,55,0.7)";
  ctx.stroke();
  for (let rr = rc + 18; rr < o.r * 0.9; rr += 24 + rng.next() * 8) {
    const n = Math.floor((TAU * rr) / 46);
    const a0 = rng.next() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU + (rng.next() - 0.5) * 0.2;
      boneLacuna(ctx, o.x + Math.cos(a) * rr, o.y + Math.sin(a) * rr, a + Math.PI / 2, rng);
    }
  }
  ctx.beginPath();
  ctx.arc(o.x, o.y, rc + 3, 0, TAU);
  ctx.fillStyle = "rgba(245,238,225,0.6)";
  ctx.fill();
  blob(ctx, o.x, o.y, rc, rng, 0.1, 12);
  ctx.fillStyle = radial(ctx, o.x, o.y, rc, [[0, "#2f2620"], [0.75, "#3e3128"], [1, "#6a5644"]]);
  ctx.fill();
}

function drawHueso(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#e6dccb", ["150,120,80", "120,100,80", "255,250,240"]);
  ctx.save();
  for (let i = 0; i < 46; i++) {
    const cx = rng.next() * FIELD;
    const cy = rng.next() < 0.5 ? -700 - rng.next() * 600 : FIELD + 700 + rng.next() * 600;
    const r = Math.abs(cy - C) + (rng.next() - 0.5) * 600;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(200, r), 0, TAU);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(140,110,80,0.18)";
    ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 320; i++) boneLacuna(ctx, rng.next() * FIELD, rng.next() * FIELD, (rng.next() - 0.5) * 0.6, rng);
  const ost = packCircles(rng, [{ x: C, y: C, r: 230 }], 16, 120, 215, -25, 80);
  const central = ost[0];
  ost.slice(1).forEach((o) => osteon(ctx, o, rng));
  // conducto de Volkmann
  const nb = ost.slice(1).sort((a, b) => Math.hypot(a.x - C, a.y - C) - Math.hypot(b.x - C, b.y - C))[0];
  if (nb) {
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.lineTo(nb.x, nb.y);
    ctx.lineCap = "round";
    ctx.lineWidth = 18;
    ctx.strokeStyle = "rgba(85,65,48,0.55)";
    ctx.stroke();
    ctx.lineWidth = 10;
    ctx.strokeStyle = "rgba(55,42,34,0.75)";
    ctx.stroke();
    osteon(ctx, central, rng);
    // tramo visible del Volkmann sobre la laminilla externa
    const a = Math.atan2(nb.y - C, nb.x - C);
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * central.r * 0.95, C + Math.sin(a) * central.r * 0.95);
    ctx.lineTo(C + Math.cos(a) * (central.r + 30), C + Math.sin(a) * (central.r + 30));
    ctx.lineWidth = 10;
    ctx.stroke();
  } else osteon(ctx, central, rng);
  finish(ctx, rng, "150,120,90", "120,110,100");
}

/* ==========================================================================
 * 6–8. Músculo
 * ========================================================================== */

interface Fiber { y: number; h: number; amp: number; wl: number; ph: number; color: string }

function stackFibers(rng: Rng, hMin: number, hMax: number, gMin: number, gMax: number, color: () => string): Fiber[] {
  const mk = (y: number, h: number): Fiber => ({ y, h, amp: 8 + rng.next() * 8, wl: 260 + rng.next() * 120, ph: rng.next() * TAU, color: color() });
  const out: Fiber[] = [mk(C, lerp(hMin, hMax, rng.next()))];
  let last = out[0];
  while (last.y - last.h > -40) {
    const h = lerp(hMin, hMax, rng.next());
    const f = mk(last.y - last.h - lerp(gMin, gMax, rng.next()) - h, h);
    out.unshift(f);
    last = f;
  }
  last = out[out.length - 1];
  while (last.y + last.h < FIELD + 40) {
    const h = lerp(hMin, hMax, rng.next());
    const f = mk(last.y + last.h + lerp(gMin, gMax, rng.next()) + h, h);
    out.push(f);
    last = f;
  }
  return out;
}

const fy = (f: Fiber, x: number) => f.y + f.amp * Math.sin(x / f.wl + f.ph) - f.amp * Math.sin(C / f.wl + f.ph) * (f.y === C ? 1 : 0);

function fiberPath(ctx: Ctx, f: Fiber, begin = true) {
  if (begin) ctx.beginPath();
  ctx.moveTo(-20, fy(f, -20) - f.h);
  for (let x = 0; x <= FIELD + 20; x += 20) ctx.lineTo(x, fy(f, x) - f.h);
  for (let x = FIELD + 20; x >= -20; x -= 20) ctx.lineTo(x, fy(f, x) + f.h);
  ctx.closePath();
}

function drawEsqueletico(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f4d9e5");
  const fs = stackFibers(rng, 48, 62, 6, 11, () => mix("#cf6c99", "#e294b6", rng.next()));
  fs.forEach((f, i) => {
    fiberPath(ctx, f);
    ctx.fillStyle = f.color;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(255,235,245,0.16)";
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 9; k++) {
      const off = -f.h + ((k + 0.5) / 9) * 2 * f.h + (rng.next() - 0.5) * 3;
      ctx.beginPath();
      for (let x = -20; x <= FIELD + 20; x += 40) {
        if (x === -20) ctx.moveTo(x, fy(f, x) + off);
        else ctx.lineTo(x, fy(f, x) + off);
      }
      ctx.stroke();
    }
    const per = 10.5 + rng.next();
    for (let x = rng.next() * per - per; x < FIELD + 10; x += per) {
      const yc = fy(f, x);
      ctx.fillStyle = "rgba(110,30,80,0.22)";
      ctx.fillRect(x, yc - f.h - 2, per * 0.5, 2 * f.h + 4);
      ctx.fillStyle = "rgba(90,20,70,0.22)";
      ctx.fillRect(x + per * 0.75 - 0.5, yc - f.h - 2, 1, 2 * f.h + 4);
    }
    ctx.restore();
    fiberPath(ctx, f);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(150,60,110,0.35)";
    ctx.stroke();
    for (let x = rng.next() * 120; x < FIELD + 20; x += 70 + rng.next() * 120) {
      const side = rng.next() < 0.5 ? -1 : 1;
      const rot = Math.atan2(fy(f, x + 5) - fy(f, x - 5), 10);
      hNuc(ctx, x, fy(f, x) + side * (f.h - 5.5), 17 + rng.next() * 6, 4.2, rot, rng, { tone: 0.65 });
    }
    // endomisio: capilares y fibroblastos
    const g = fs[i + 1];
    if (g) {
      for (let k = 0; k < 4; k++) {
        const x = rng.next() * FIELD;
        const y = (fy(f, x) + f.h + fy(g, x) - g.h) / 2;
        if (rng.next() < 0.5) hNuc(ctx, x, y, 9, 2, 0, rng, { tone: 0.9 });
        else rbc(ctx, x, y, rng, { r: 6, pallor: 0.2 });
      }
    }
  });
  finish(ctx, rng);
}

function drawCardiaco(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f5dbe6");
  const fs = stackFibers(rng, 26, 34, 10, 18, () => mix("#d77fa6", "#e39abb", rng.next()));
  // ramificaciones entre fibras vecinas
  const branches: Pt[][] = [];
  for (let i = 0; i < fs.length - 1; i++) {
    const a = fs[i];
    const b = fs[i + 1];
    const n = 2 + rng.int(2);
    for (let k = 0; k < n; k++) {
      const x0 = rng.next() * FIELD;
      const dir = rng.next() < 0.5 ? 1 : -1;
      const x1 = x0 + dir * (50 + rng.next() * 40);
      const w = 40 + rng.next() * 20;
      branches.push([
        [x0, fy(a, x0) + a.h - 6],
        [x0 + w, fy(a, x0 + w) + a.h - 6],
        [x1 + w, fy(b, x1 + w) - b.h + 6],
        [x1, fy(b, x1) - b.h + 6]
      ]);
    }
  }
  const unionPath = () => {
    ctx.beginPath();
    fs.forEach((f) => fiberPath(ctx, f, false));
    branches.forEach((q) => {
      ctx.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]);
      ctx.closePath();
    });
  };
  fs.forEach((f) => {
    fiberPath(ctx, f);
    ctx.fillStyle = f.color;
    ctx.fill();
  });
  branches.forEach((q) => {
    ctx.beginPath();
    ctx.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]);
    ctx.closePath();
    ctx.fillStyle = "#dc8cb0";
    ctx.fill();
  });
  ctx.save();
  unionPath();
  ctx.clip("nonzero");
  for (let x = 0; x < FIELD; x += 11) {
    ctx.fillStyle = "rgba(110,30,80,0.11)";
    ctx.fillRect(x, 0, 5, FIELD);
  }
  ctx.restore();
  unionPath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(160,70,120,0.25)";
  ctx.stroke();
  fs.forEach((f, i) => {
    const nucX: number[] = [];
    for (let x = rng.next() * 140; x < FIELD + 20; x += 100 + rng.next() * 80) nucX.push(x);
    if (f.y === C) nucX.push(C + 5);
    nucX.forEach((x) => {
      const y = fy(f, x);
      const rot = Math.atan2(fy(f, x + 5) - fy(f, x - 5), 10);
      soft(ctx, x - 26, y, 14, "255,240,245", 0.7);
      soft(ctx, x + 26, y, 14, "255,240,245", 0.7);
      ctx.save();
      ctx.globalAlpha = 0.6;
      granules(ctx, x + (rng.next() < 0.5 ? -26 : 26), y, 7, 6, 1.4, "#b98a3a", rng);
      ctx.restore();
      hNuc(ctx, x, y, 15 + rng.next() * 4, 7, rot, rng, { tone: 0.3, nucleolus: rng.next() < 0.5 });
    });
    // discos intercalares escalonados
    const discs: number[] = [];
    for (let x = rng.next() * 100; x < FIELD; x += 70 + rng.next() * 90) discs.push(x);
    if (f.y === C) discs.push(C + 70);
    discs.forEach((x) => {
      if (nucX.some((n) => Math.abs(n - x) < 30)) return;
      const y0 = fy(f, x) - f.h;
      const steps = 3;
      ctx.beginPath();
      let cx = x;
      ctx.moveTo(cx, y0);
      for (let s = 0; s < steps; s++) {
        const ya = y0 + ((s + 1) / steps) * 2 * f.h;
        ctx.lineTo(cx, ya - (2 * f.h) / steps / 2);
        cx += (s % 2 ? -1 : 1) * (5 + rng.next() * 3);
        ctx.lineTo(cx, ya - (2 * f.h) / steps / 2);
        ctx.lineTo(cx, ya);
      }
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "rgba(70,25,80,0.7)";
      ctx.stroke();
    });
    const g = fs[i + 1];
    if (g) {
      for (let k = 0; k < 5; k++) {
        const x = rng.next() * FIELD;
        const y = (fy(f, x) + f.h + fy(g, x) - g.h) / 2;
        if (rng.next() < 0.4) hNuc(ctx, x, y, 8, 2.2, 0, rng, { tone: 0.9 });
        else rbc(ctx, x, y, rng, { r: 6, pallor: 0.2 });
      }
    }
  });
  finish(ctx, rng);
}

function spindle(ctx: Ctx, x: number, y: number, L: number, W: number, a: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(-L / 2, 0);
  ctx.quadraticCurveTo(0, -W * 2, L / 2, 0);
  ctx.quadraticCurveTo(0, W * 2, -L / 2, 0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(170,80,130,0.15)";
  ctx.stroke();
  ctx.restore();
}

function drawLiso(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f0cddd");
  const split = 1240 + rng.next() * 60;
  const ang0 = (rng.next() - 0.5) * 0.25;
  const nucs: { x: number; y: number; a: number }[] = [];
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  for (let y = -20; y < split; y += 13) {
    let x = -rng.next() * 200;
    while (x < FIELD + 100) {
      const L = 190 + rng.next() * 90;
      const cx = x + L / 2;
      const cy = y + (rng.next() - 0.5) * 6;
      const a = ang0 + (rng.next() - 0.5) * 0.08;
      spindle(ctx, cx, cy, L, 8 + rng.next() * 3, a, mix("#e9a6c4", "#df92b6", rng.next(), 0.6));
      if (rng.next() < 0.42 && cy < split - 10) nucs.push({ x: cx, y: cy, a });
      x += L * 0.55 + rng.next() * 30;
    }
  }
  ctx.restore();
  nucs.forEach((n) => {
    if (rng.next() < 0.15) {
      // núcleo en sacacorchos (célula contraída)
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(n.a);
      ctx.beginPath();
      for (let u = -20; u <= 20; u += 2) {
        const v = Math.sin(u / 2.6) * 2.2;
        if (u === -20) ctx.moveTo(u, v);
        else ctx.lineTo(u, v);
      }
      ctx.lineCap = "round";
      ctx.lineWidth = 6;
      ctx.strokeStyle = "rgba(60,40,120,0.85)";
      ctx.stroke();
      ctx.restore();
    } else hNuc(ctx, n.x, n.y, 21 + rng.next() * 8, 3.4 + rng.next() * 0.8, n.a, rng, { tone: 0.6, wob: 0.03 });
  });
  // tabique conectivo
  bandPath(ctx, () => split, () => split + 50);
  ctx.fillStyle = "#f6dde8";
  ctx.fill();
  fibers(ctx, rng, 90, [0, split + 5, FIELD, split + 45], { color: "rgba(214,120,165,0.35)", ang: 0, spread: 0.3, len: 120, w: 1.6, amp: 3 });
  for (let i = 0; i < 10; i++) hNuc(ctx, rng.next() * FIELD, split + 10 + rng.next() * 30, 10, 2.5, 0, rng, { tone: 0.85 });
  // capa en corte transversal
  const pts = jgrid(rng, 22, 20, 5, -20, split + 50, FIELD + 20, FIELD + 20);
  const polys = voronoi(pts, 30);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-20, split + 52, FIELD + 40, FIELD);
  ctx.clip();
  polys.forEach((p, i) => {
    if (p.length < 3) return;
    roundPoly(ctx, shrink(p, 1.3), 0.3);
    ctx.fillStyle = mix("#df95b8", "#e8aac6", rng.next());
    ctx.fill();
    if (rng.next() < 0.3) hNuc(ctx, pts[i][0], pts[i][1], 4.5, 4.2, 0, rng, { tone: 0.7 });
  });
  ctx.restore();
  finish(ctx, rng);
}

/* ==========================================================================
 * 9. Neurona motora del asta anterior
 * ========================================================================== */

interface NeuronDef { x: number; y: number; r: number; nucleus: boolean }

function neuron(ctx: Ctx, n: NeuronDef, rng: Rng) {
  const k = 3 + rng.int(4);
  const base = rng.next() * TAU;
  const angs = Array.from({ length: k }, (_, i) => base + (i / k) * TAU + (rng.next() - 0.5) * (TAU / k) * 0.8);
  const axonA = base + (0.5 / k) * TAU;
  const offs = wob(rng, 14, 0.12);
  const processes: Pt[][] = angs.map((a) => {
    // en un corte, unas dendritas se ven largas y otras salen del plano y quedan cortas
    const L = n.r * (rng.next() < 0.35 ? 0.5 + rng.next() * 0.9 : 1.8 + rng.next() * 2.6);
    const bend = (rng.next() - 0.5) * L * 0.9;
    const wf = 0.2 + rng.next() * 0.2;
    const p0: Pt = [n.x + Math.cos(a) * n.r * 0.6, n.y + Math.sin(a) * n.r * 0.6];
    const p2: Pt = [n.x + Math.cos(a) * (n.r + L), n.y + Math.sin(a) * (n.r + L)];
    const p1: Pt = [(p0[0] + p2[0]) / 2 - Math.sin(a) * bend, (p0[1] + p2[1]) / 2 + Math.cos(a) * bend];
    const left: Pt[] = [];
    const right: Pt[] = [];
    for (let s = 0; s <= 12; s++) {
      const t = s / 12;
      const x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
      const y = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
      const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
      const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
      const L2 = Math.hypot(dx, dy) || 1;
      const w = n.r * wf * Math.pow(1 - t, 1.5) + 1.5;
      left.push([x - (dy / L2) * w, y + (dx / L2) * w]);
      right.push([x + (dy / L2) * w, y - (dx / L2) * w]);
    }
    const poly = [...left, ...right.reverse()];
    // mismo sentido de giro que el soma para que el relleno "nonzero" sea una unión
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      area += x1 * y2 - x2 * y1;
    }
    return area < 0 ? poly.reverse() : poly;
  });
  const body = (begin: boolean) => {
    if (begin) ctx.beginPath();
    const n2 = offs.length;
    for (let i = 0; i <= n2; i++) {
      const p = shapePoint(n.x, n.y, n.r, offs, (i / n2) * TAU);
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    processes.forEach((pp) => {
      ctx.moveTo(pp[0][0], pp[0][1]);
      pp.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
    });
  };
  // axón y cono axónico (sin Nissl)
  const ax0: Pt = [n.x + Math.cos(axonA) * n.r * 0.8, n.y + Math.sin(axonA) * n.r * 0.8];
  ctx.beginPath();
  ctx.moveTo(ax0[0] - Math.sin(axonA) * n.r * 0.3, ax0[1] + Math.cos(axonA) * n.r * 0.3);
  ctx.lineTo(n.x + Math.cos(axonA) * n.r * 1.5, n.y + Math.sin(axonA) * n.r * 1.5);
  ctx.lineTo(ax0[0] + Math.sin(axonA) * n.r * 0.3, ax0[1] - Math.cos(axonA) * n.r * 0.3);
  ctx.closePath();
  ctx.fillStyle = "#e3bfd8";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(n.x + Math.cos(axonA) * n.r * 1.4, n.y + Math.sin(axonA) * n.r * 1.4);
  ctx.lineTo(n.x + Math.cos(axonA) * n.r * 4.5, n.y + Math.sin(axonA) * n.r * 4.5 + 20);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(220,170,205,0.9)";
  ctx.stroke();
  // halo de retracción y cuerpo
  body(true);
  ctx.lineWidth = 10;
  ctx.strokeStyle = "rgba(255,245,250,0.6)";
  ctx.stroke();
  ctx.fillStyle = "#cf9cc6";
  ctx.fill("nonzero");
  ctx.save();
  body(true);
  ctx.clip("nonzero");
  const nr = n.r * 0.3;
  const nissl = Math.round(n.r * n.r * 0.14);
  for (let i = 0; i < nissl; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * n.r * 1.6;
    const x = n.x + Math.cos(a) * d;
    const y = n.y + Math.sin(a) * d;
    const da = Math.abs(((a - axonA + Math.PI * 3) % TAU) - Math.PI);
    if (da < 0.4 && d > n.r * 0.45) continue;
    if (Math.hypot(x - n.x, y - n.y) < nr + 4) continue;
    blob(ctx, x, y, 2.5 + rng.next() * 3.5, rng, 0.35, 7);
    ctx.fillStyle = "rgba(65,45,135,0.6)";
    ctx.fill();
  }
  ctx.restore();
  if (n.nucleus) {
    ctx.beginPath();
    ctx.arc(n.x, n.y, nr, 0, TAU);
    ctx.fillStyle = "#f3e8f2";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "rgba(70,50,130,0.7)";
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha = 0.35;
    granules(ctx, n.x, n.y, nr * 0.9, 40, 0.9, "#5a46a0", rng);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(n.x + nr * 0.15, n.y - nr * 0.1, Math.max(4, n.r * 0.08), 0, TAU);
    ctx.fillStyle = "#2f1f6a";
    ctx.fill();
  }
  // células satélite
  for (let i = 0; i < 3 + rng.int(3); i++) {
    const a = rng.next() * TAU;
    hNuc(ctx, n.x + Math.cos(a) * n.r * 1.08, n.y + Math.sin(a) * n.r * 1.08, 5.5, 4.5, a, rng, { tone: 0.9 });
  }
}

function drawNeurona(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#e9c6d9");
  fibers(ctx, rng, 2600, [0, 0, FIELD, FIELD], { color: "rgba(160,95,150,0.13)", ang: 0, spread: TAU, len: 45, w: 1, amp: 3 });
  for (let i = 0; i < 6; i++) vessel(ctx, rng.next() * FIELD, rng.next() * FIELD, 10 + rng.next() * 6, rng);
  const ns: NeuronDef[] = [
    { x: C, y: C, r: 105, nucleus: true },
    { x: C - 540 + rng.next() * 60, y: C + 400 + rng.next() * 60, r: 72, nucleus: true },
    { x: C + 500 + rng.next() * 60, y: C - 430 - rng.next() * 60, r: 68, nucleus: rng.next() < 0.5 },
    { x: C + 560, y: C + 520, r: 55, nucleus: false }
  ];
  for (let i = 0; i < 380; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (ns.some((n) => Math.hypot(n.x - x, n.y - y) < n.r + 25)) continue;
    const t = rng.next();
    if (t < 0.5) {
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, TAU);
      ctx.fillStyle = "rgba(255,248,252,0.5)";
      ctx.fill();
      hNuc(ctx, x, y, 5.5, 5.3, 0, rng, { tone: 0.95 });
    } else if (t < 0.85) hNuc(ctx, x, y, 7.5, 6, rng.next() * TAU, rng, { tone: 0.3 });
    else hNuc(ctx, x, y, 7, 3, rng.next() * TAU, rng, { tone: 0.9 });
  }
  ns.slice(1).forEach((n) => neuron(ctx, n, rng));
  neuron(ctx, ns[0], rng);
  finish(ctx, rng);
}

/* ==========================================================================
 * 10. Hígado
 * ========================================================================== */

function portalTriad(ctx: Ctx, x: number, y: number, rng: Rng) {
  const offs = wob(rng, 14, 0.2);
  shapePath(ctx, x, y, 125, offs);
  ctx.fillStyle = "#f3cfe0";
  ctx.fill();
  ctx.save();
  ctx.clip();
  fibers(ctx, rng, 120, [x - 130, y - 130, x + 130, y + 130], { color: "rgba(214,120,165,0.35)", ang: 0, spread: TAU, len: 50, w: 1.6, amp: 3 });
  for (let i = 0; i < 22; i++) {
    const a = rng.next() * TAU;
    const d = rng.next() * 110;
    hNuc(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 5, 4.8, 0, rng, { tone: 0.95 });
  }
  ctx.restore();
  const vx = x + 20;
  const vy = y - 15;
  const vo = wob(rng, 12, 0.15);
  shapePath(ctx, vx, vy, 55, vo, rng.next() * TAU, 1.3);
  ctx.fillStyle = "#fcf6f9";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(190,100,150,0.5)";
  ctx.stroke();
  for (let i = 0; i < 5; i++) rbc(ctx, vx + (rng.next() - 0.5) * 50, vy + (rng.next() - 0.5) * 40, rng, { r: 7, pallor: 0.2 });
  // arteria hepática
  const ax = x - 60;
  const ay = y + 40;
  ctx.beginPath();
  ctx.arc(ax, ay, 22, 0, TAU);
  ctx.fillStyle = "#d77aa6";
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    hNuc(ctx, ax + Math.cos(a) * 16, ay + Math.sin(a) * 16, 5, 2, a + Math.PI / 2, rng, { tone: 0.8 });
  }
  ctx.beginPath();
  ctx.arc(ax, ay, 9, 0, TAU);
  ctx.fillStyle = "#fbf2f6";
  ctx.fill();
  // conducto biliar
  const bx = x + 45;
  const by = y + 60;
  ctx.beginPath();
  ctx.arc(bx, by, 26, 0, TAU);
  ctx.fillStyle = "#e2b4cf";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx, by, 9, 0, TAU);
  ctx.fillStyle = "#fbf2f6";
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    hNuc(ctx, bx + Math.cos(a) * 18, by + Math.sin(a) * 18, 5, 4.6, a, rng, { tone: 0.75 });
  }
}

function drawHigado(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f3d2e1");
  const RV = 70;
  const nSec = (r: number) => (r < 300 ? 18 : r < 640 ? 36 : 72);
  const warp = (r: number, a: number) => a + 0.07 * Math.sin(r / 85 + a * 6) + 0.03 * Math.sin(r / 31 + a * 11);
  const a0 = rng.next() * TAU;
  const pts: Pt[] = [];
  for (let r = RV + 28; r < 1180; r += 48) {
    const n = nSec(r);
    const arc = TAU / n;
    const m = Math.max(1, Math.round((r * arc) / 50));
    for (let s = 0; s < n; s++)
      for (let j = 0; j < m; j++) {
        const a = a0 + s * arc + ((j + 0.5) * arc) / m + ((rng.next() - 0.5) * 0.15 * arc) / m;
        const aw = warp(r, a);
        const rr = r + (rng.next() - 0.5) * 10;
        const x = C + Math.cos(aw) * rr;
        const y = C + Math.sin(aw) * rr;
        if (inField(x, y, 70)) pts.push([x, y]);
      }
  }
  const polys = voronoi(pts, 60);
  polys.forEach((p) => {
    if (p.length < 3) return;
    roundPoly(ctx, shrink(p, 1.5), 0.2);
    ctx.fillStyle = mix("#e294b6", "#ecafc9", rng.next());
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(170,80,130,0.3)";
    ctx.stroke();
  });
  // sinusoides
  const lines: { a: number; r0: number }[] = [];
  for (let i = 0; i < 18; i++) lines.push({ a: a0 + (i * TAU) / 18, r0: RV });
  for (let i = 1; i < 36; i += 2) lines.push({ a: a0 + (i * TAU) / 36, r0: 300 - 24 });
  for (let i = 1; i < 72; i += 2) lines.push({ a: a0 + (i * TAU) / 72, r0: 640 - 24 });
  ctx.lineCap = "round";
  lines.forEach((l) => {
    const path: Pt[] = [];
    for (let r = l.r0; r < 1200; r += 12) {
      const aw = warp(r, l.a);
      path.push([C + Math.cos(aw) * r, C + Math.sin(aw) * r]);
    }
    ctx.beginPath();
    path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = 6 + rng.next() * 2.5;
    ctx.strokeStyle = "rgba(250,236,243,0.92)";
    ctx.stroke();
    path.forEach(([x, y], i) => {
      if (i % 3 || !inField(x, y, 10)) return;
      const t = rng.next();
      const aw = warp(l.r0 + i * 12, l.a);
      if (t < 0.12) rbc(ctx, x, y, rng, { r: 5.5, pallor: 0.15 });
      else if (t < 0.2) hNuc(ctx, x, y, 8, 2.8, aw, rng, { tone: 0.85 });
    });
  });
  pts.forEach(([x, y]) => {
    if (!inField(x, y, 20)) return;
    const radial = Math.atan2(y - C, x - C);
    if (rng.next() < 0.12) {
      const px = -Math.sin(radial) * 11;
      const py = Math.cos(radial) * 11;
      hNuc(ctx, x + px, y + py, 9, 8.6, 0, rng, { tone: 0.3, nucleolus: true });
      hNuc(ctx, x - px, y - py, 9, 8.6, 0, rng, { tone: 0.3, nucleolus: true });
    } else hNuc(ctx, x, y, 10 + rng.next() * 1.5, 9.5, rng.next() * TAU, rng, { tone: 0.3, nucleolus: true });
  });
  // vena central
  blob(ctx, C, C, RV, rng, 0.1, 14);
  ctx.fillStyle = "#fcf6f9";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(190,100,150,0.5)";
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rng.next() * 0.5;
    hNuc(ctx, C + Math.cos(a) * (RV - 2), C + Math.sin(a) * (RV - 2), 9, 2.4, a + Math.PI / 2, rng, { tone: 0.85 });
  }
  for (let i = 0; i < 6; i++) rbc(ctx, C + (rng.next() - 0.5) * 70, C + (rng.next() - 0.5) * 70, rng, { r: 8, pallor: 0.2 });
  // espacios porta en los vértices del lobulillo
  for (let k = 0; k < 6; k++) {
    const a = a0 + Math.PI / 6 + (k * TAU) / 6;
    const x = C + Math.cos(a) * 690;
    const y = C + Math.sin(a) * 690;
    if (inField(x, y, 60)) portalTriad(ctx, x, y, rng);
  }
  finish(ctx, rng);
}

/* ==========================================================================
 * 11. Riñón: glomérulo y túbulos
 * ========================================================================== */

function tubule(ctx: Ctx, t: Circ, kind: "pct" | "dct" | "md", rng: Rng) {
  const offs = wob(rng, 14, 0.07);
  shapePath(ctx, t.x, t.y, t.r, offs);
  ctx.fillStyle = kind === "pct" ? mix("#da86ad", "#e295b9", rng.next()) : mix("#e7adc8", "#ecb9d0", rng.next());
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "rgba(160,70,120,0.5)";
  ctx.stroke();
  const rl = kind === "pct" ? t.r * 0.32 : t.r * 0.45;
  if (kind === "pct") {
    ctx.save();
    ctx.globalAlpha = 0.18;
    granules(ctx, t.x, t.y, t.r * 0.95, Math.round(t.r * 2), 1.4, "#8a2a68", rng);
    ctx.restore();
  }
  blob(ctx, t.x, t.y, rl, rng, kind === "pct" ? 0.28 : 0.1, 10);
  ctx.fillStyle = kind === "pct" ? "#f6e6ee" : "#fcf5f8";
  ctx.fill();
  if (kind === "pct") {
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(222,140,180,0.6)";
    ctx.stroke();
  }
  const n = kind === "pct" ? 5 + rng.int(3) : kind === "md" ? 16 : 8 + rng.int(4);
  const a0 = rng.next() * TAU;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + (rng.next() - 0.5) * 0.3;
    if (kind === "dct" && rng.next() < 0.5) {
      ctx.beginPath();
      ctx.moveTo(t.x + Math.cos(a + Math.PI / n) * rl, t.y + Math.sin(a + Math.PI / n) * rl);
      ctx.lineTo(t.x + Math.cos(a + Math.PI / n) * t.r, t.y + Math.sin(a + Math.PI / n) * t.r);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = "rgba(160,80,130,0.3)";
      ctx.stroke();
    }
    const d = kind === "pct" ? (rl + t.r) / 2 + t.r * 0.12 : (rl + t.r) / 2;
    const r = kind === "md" ? 5.5 : 6.2;
    hNuc(ctx, t.x + Math.cos(a) * d, t.y + Math.sin(a) * d, r, kind === "md" ? r * 1.5 : r * 0.95, a, rng, { tone: kind === "md" ? 0.8 : 0.5 });
  }
}

function drawGlomerulo(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f0d0df");
  const RC = 205;
  const aV = rng.next() * TAU;
  const md = { x: C + Math.cos(aV) * (RC + 80), y: C + Math.sin(aV) * (RC + 80), r: 70 };
  const tubs = packCircles(rng, [{ x: C, y: C, r: RC }, md], 220, 50, 90, 5);
  for (let i = 0; i < 220; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (tubs.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + 4)) continue;
    rbc(ctx, x, y, rng, { r: 6, pallor: 0.2 });
  }
  tubs.slice(2).forEach((t) => tubule(ctx, t, rng.next() < 0.65 ? "pct" : "dct", rng));
  tubule(ctx, md, "md", rng);
  // corpúsculo renal
  ctx.beginPath();
  ctx.arc(C, C, RC, 0, TAU);
  ctx.fillStyle = "#fbf3f7";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(205,110,160,0.8)";
  ctx.stroke();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + rng.next() * 0.3;
    hNuc(ctx, C + Math.cos(a) * RC, C + Math.sin(a) * RC, 10, 2.8, a + Math.PI / 2, rng, { tone: 0.85 });
  }
  // arteriola en el polo vascular
  const vx = C + Math.cos(aV) * (RC - 10);
  const vy = C + Math.sin(aV) * (RC - 10);
  ctx.beginPath();
  ctx.arc(vx, vy, 30, 0, TAU);
  ctx.fillStyle = "#d77aa6";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(vx, vy, 11, 0, TAU);
  ctx.fillStyle = "#fbf2f6";
  ctx.fill();
  // ovillo capilar lobulado
  const tx = C + Math.cos(aV) * 12;
  const ty = C + Math.sin(aV) * 12;
  const lobes: Circ[] = [{ x: tx, y: ty, r: 95 }];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + rng.next() * 0.4;
    lobes.push({ x: tx + Math.cos(a) * 85, y: ty + Math.sin(a) * 85, r: 65 + rng.next() * 15 });
  }
  const tuft = () => {
    ctx.beginPath();
    lobes.forEach((l) => {
      ctx.moveTo(l.x + l.r, l.y);
      ctx.arc(l.x, l.y, l.r, 0, TAU);
    });
  };
  tuft();
  ctx.fillStyle = "#dc95b8";
  ctx.fill("nonzero");
  ctx.save();
  tuft();
  ctx.clip("nonzero");
  for (let i = 0; i < 70; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * 165;
    const x = tx + Math.cos(a) * d;
    const y = ty + Math.sin(a) * d;
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + rng.next() * 7, 5 + rng.next() * 4, rng.next() * TAU, 0, TAU);
    ctx.fillStyle = "#fbf1f6";
    ctx.fill();
    if (rng.next() < 0.45) rbc(ctx, x, y, rng, { r: 5.5, pallor: 0.1, tone: "#d0647a" });
  }
  for (let i = 0; i < 110; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * 170;
    hNuc(ctx, tx + Math.cos(a) * d, ty + Math.sin(a) * d, 4.5 + rng.next() * 1.5, 4.2, rng.next() * TAU, rng, { tone: 0.85 });
  }
  ctx.restore();
  finish(ctx, rng);
}

/* ==========================================================================
 * 12. Pulmón: alvéolos
 * ========================================================================== */

function drawAlveolos(ctx: Ctx, rng: Rng) {
  ctx.fillStyle = "#e7a7c4";
  ctx.fillRect(0, 0, FIELD, FIELD);
  const br = { x: C - 470 + rng.next() * 60, y: C + 430 + rng.next() * 60, r: 170 };
  const art = { x: br.x + 230, y: br.y + 60, r: 80 };
  const pts = jgrid(rng, 175, 160, 42).filter(([x, y]) => Math.hypot(x - br.x, y - br.y) > br.r + 70 && Math.hypot(x - art.x, y - art.y) > art.r + 70);
  const polys = voronoi(pts, 160).map((p) => (p.length >= 3 ? shrink(p, 5 + rng.next() * 3) : p));
  // núcleos de los tabiques (se dibujan antes y luego se tapan con las luces)
  for (let i = 0; i < 2600; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const t = rng.next();
    if (t < 0.3) rbc(ctx, x, y, rng, { r: 6.5, pallor: 0.15 });
    else hNuc(ctx, x, y, 6 + rng.next() * 2, 3.2, rng.next() * TAU, rng, { tone: 0.85 });
  }
  polys.forEach((p) => {
    if (p.length < 3) return;
    roundPoly(ctx, p, 0.42);
    ctx.fillStyle = "#fbf6f8";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(190,90,140,0.4)";
    ctx.stroke();
  });
  // neumocitos tipo II en las esquinas y macrófagos alveolares
  polys.forEach((p) => {
    if (p.length < 3) return;
    if (rng.next() < 0.5) {
      const v = p[rng.int(p.length)];
      const [cx, cy] = centroid(p);
      const x = v[0] + (cx - v[0]) * 0.12;
      const y = v[1] + (cy - v[1]) * 0.12;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, TAU);
      ctx.fillStyle = "rgba(236,200,222,0.95)";
      ctx.fill();
      ctx.save();
      ctx.globalAlpha = 0.6;
      granules(ctx, x, y, 8, 8, 1.4, "#ffffff", rng);
      ctx.restore();
      hNuc(ctx, x, y, 5, 4.8, 0, rng, { tone: 0.6 });
    }
    if (rng.next() < 0.12) {
      const [cx, cy] = centroid(p);
      const x = cx + (rng.next() - 0.5) * 50;
      const y = cy + (rng.next() - 0.5) * 50;
      blob(ctx, x, y, 14, rng, 0.15, 10);
      ctx.fillStyle = "rgba(225,175,190,0.9)";
      ctx.fill();
      granules(ctx, x, y, 11, 14, 1.6, "rgba(140,100,60,0.75)", rng);
      hNuc(ctx, x - 3, y, 6, 5, 0, rng, { tone: 0.7 });
    }
  });
  // bronquiolo
  ctx.beginPath();
  ctx.arc(br.x, br.y, br.r + 28, 0, TAU);
  ctx.fillStyle = "#e08cb3";
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    hNuc(ctx, br.x + Math.cos(a) * (br.r + 16), br.y + Math.sin(a) * (br.r + 16), 13, 2.8, a + Math.PI / 2, rng, { tone: 0.7 });
  }
  const bo = wob(rng, 22, 0.12);
  shapePath(ctx, br.x, br.y, br.r, bo);
  ctx.fillStyle = "#eab3cc";
  ctx.fill();
  shapePath(ctx, br.x, br.y, br.r - 30, bo);
  ctx.fillStyle = "#fbf5f8";
  ctx.fill();
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * TAU;
    const p = shapePoint(br.x, br.y, br.r - 14, bo, a);
    hNuc(ctx, p[0], p[1], 8, 4, a, rng, { tone: 0.6 });
  }
  // arteria pulmonar
  ctx.beginPath();
  ctx.arc(art.x, art.y, art.r, 0, TAU);
  ctx.fillStyle = "#d77aa6";
  ctx.fill();
  vessel(ctx, art.x, art.y, art.r - 22, rng, 1, "rgba(215,122,166,0.6)");
  finish(ctx, rng);
}

/* ==========================================================================
 * 13. Tiroides
 * ========================================================================== */

function drawTiroides(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f2cfe0");
  const fols = packCircles(rng, [{ x: C, y: C, r: 150 }], 60, 45, 180, 14);
  for (let i = 0; i < 400; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (fols.some((f) => Math.hypot(f.x - x, f.y - y) < f.r + 3)) continue;
    if (rng.next() < 0.5) rbc(ctx, x, y, rng, { r: 6, pallor: 0.2 });
    else if (rng.next() < 0.85) hNuc(ctx, x, y, 7, 3, rng.next() * TAU, rng, { tone: 0.85 });
    else {
      // célula parafolicular (C)
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, TAU);
      ctx.fillStyle = "rgba(245,228,238,0.95)";
      ctx.fill();
      hNuc(ctx, x, y, 5.5, 5.3, 0, rng, { tone: 0.4 });
    }
  }
  fols.forEach((f) => {
    const offs = wob(rng, 16, 0.08);
    shapePath(ctx, f.x, f.y, f.r, offs);
    ctx.fillStyle = "#d998bb";
    ctx.fill();
    const rc = f.r - 15;
    const small = f.r < 80;
    shapePath(ctx, f.x, f.y, rc, offs);
    ctx.fillStyle = small ? mix("#eaa6c6", "#efb8d2", rng.next()) : mix("#e283b0", "#e795ba", rng.next());
    ctx.fill();
    // vacuolas de reabsorción en el borde del coloide
    const nv = small ? 10 : Math.round(rc / 14);
    ctx.fillStyle = "#fbf4f8";
    for (let i = 0; i < nv; i++) {
      if (rng.next() < 0.5) continue;
      const a = rng.next() * TAU;
      const p = shapePoint(f.x, f.y, rc, offs, a);
      ctx.beginPath();
      ctx.arc(p[0], p[1], 3 + rng.next() * 5, 0, TAU);
      ctx.fill();
    }
    if (!small && rng.next() < 0.4) {
      ctx.beginPath();
      const a = rng.next() * TAU;
      ctx.moveTo(f.x + Math.cos(a) * rc * 0.6, f.y + Math.sin(a) * rc * 0.6);
      ctx.quadraticCurveTo(f.x + (rng.next() - 0.5) * rc * 0.4, f.y + (rng.next() - 0.5) * rc * 0.4, f.x - Math.cos(a) * rc * 0.5, f.y - Math.sin(a) * rc * 0.5);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,250,252,0.9)";
      ctx.stroke();
    }
    const n = Math.max(6, Math.round((TAU * (f.r - 8)) / 15));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (rng.next() - 0.5) * 0.08;
      const p = shapePoint(f.x, f.y, f.r - 7.5, offs, a);
      hNuc(ctx, p[0], p[1], 5.6, 5, a, rng, { tone: 0.75 });
    }
  });
  finish(ctx, rng);
}

/* ==========================================================================
 * 14. Tejido adiposo unilocular
 * ========================================================================== */

function drawAdiposo(ctx: Ctx, rng: Rng) {
  ctx.fillStyle = "#e49ec0";
  ctx.fillRect(0, 0, FIELD, FIELD);
  // tabique conectivo diagonal
  const ang = 0.5 + rng.next() * 0.6;
  const off = (rng.next() < 0.5 ? -1 : 1) * (380 + rng.next() * 120);
  const distSept = (x: number, y: number) => Math.abs((x - C) * Math.sin(ang) - (y - C) * Math.cos(ang) - off);
  const pts = jgrid(rng, 165, 150, 40).filter(([x, y]) => distSept(x, y) > 75);
  const polys = voronoi(pts, 150);
  polys.forEach((p) => {
    if (p.length < 3) return;
    const pp = shrink(p, 2.4);
    roundPoly(ctx, pp, 0.12);
    ctx.fillStyle = "#fdfafb";
    ctx.fill();
    if (rng.next() < 0.3) {
      ctx.save();
      ctx.clip();
      const [cx, cy] = centroid(pp);
      soft(ctx, cx, cy, 70, "220,200,215", 0.25);
      ctx.restore();
    }
  });
  // septo
  ctx.save();
  ctx.translate(C, C);
  ctx.rotate(ang);
  {
    const ph1 = rng.next() * TAU, ph2 = rng.next() * TAU;
    const top = (u: number) => -off - 62 + 16 * Math.sin(u / 170 + ph1) + 8 * Math.sin(u / 53 + ph2);
    const bot = (u: number) => -off + 62 + 16 * Math.sin(u / 190 + ph2) + 8 * Math.sin(u / 61 + ph1);
    ctx.beginPath();
    for (let u = -1400; u <= 1400; u += 20) ctx.lineTo(u, top(u));
    for (let u = 1400; u >= -1400; u -= 20) ctx.lineTo(u, bot(u));
    ctx.closePath();
    ctx.fillStyle = "#efbcd3";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(215,120,165,0.45)";
    ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 500; i++) {
    const u = (rng.next() - 0.5) * 2400;
    const v = (rng.next() - 0.5) * 110;
    const x = C + Math.cos(ang) * u - Math.sin(ang) * (-off + v);
    const y = C + Math.sin(ang) * u + Math.cos(ang) * (-off + v);
    if (!inField(x, y, 20)) continue;
    if (rng.next() < 0.75) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * 40, y + Math.sin(ang) * 40);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "rgba(205,100,150,0.35)";
      ctx.stroke();
    } else hNuc(ctx, x, y, 10, 2.6, ang, rng, { tone: 0.85 });
  }
  {
    const u = (rng.next() - 0.5) * 600;
    const x = C + Math.cos(ang) * u + Math.sin(ang) * off;
    const y = C + Math.sin(ang) * u - Math.cos(ang) * off;
    ctx.beginPath();
    ctx.arc(x, y, 42, 0, TAU);
    ctx.fillStyle = "#d77aa6";
    ctx.fill();
    vessel(ctx, x, y, 22, rng, 1);
  }
  // núcleos periféricos en anillo de sello y capilares
  polys.forEach((p) => {
    if (p.length < 3) return;
    if (rng.next() < 0.2) {
      const i = rng.int(p.length);
      const a = p[i];
      const b = p[(i + 1) % p.length];
      const [cx, cy] = centroid(p);
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      const L = Math.hypot(cx - mx, cy - my) || 1;
      hNuc(ctx, mx + ((cx - mx) / L) * 5, my + ((cy - my) / L) * 5, 12, 3.4, Math.atan2(b[1] - a[1], b[0] - a[0]), rng, { tone: 0.8 });
    }
    if (rng.next() < 0.25) {
      const v = p[rng.int(p.length)];
      rbc(ctx, v[0], v[1], rng, { r: 6, pallor: 0.15 });
    }
  });
  finish(ctx, rng);
}

/* ==========================================================================
 * 15. Vellosidades coriónicas (placenta)
 * ========================================================================== */

function drawPlacenta(ctx: Ctx, rng: Rng) {
  tissueBackground(ctx, rng, "#f6e6ed", ["230,160,190", "200,180,220", "255,255,255"]);
  const villi = packCircles(rng, [{ x: C, y: C, r: 200 }], 32, 45, 150, 22);
  for (let i = 0; i < 1100; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (villi.some((v) => Math.hypot(v.x - x, v.y - y) < v.r * 1.25 + 10)) continue;
    rbc(ctx, x, y, rng, { r: 14 });
  }
  villi.forEach((v, idx) => {
    const stem = idx === 0;
    const offs = wob(rng, 16, stem ? 0.1 : 0.16);
    const ecc = 1 + rng.next() * 0.35;
    const rot = rng.next() * TAU;
    shapePath(ctx, v.x, v.y, v.r, offs, rot, ecc);
    ctx.fillStyle = "#c98bbb";
    ctx.fill();
    shapePath(ctx, v.x, v.y, v.r - 9, offs, rot, ecc);
    ctx.fillStyle = stem ? "#ecbfd5" : "#f0cde0";
    ctx.fill();
    ctx.save();
    ctx.clip();
    fibers(ctx, rng, Math.round(v.r * (stem ? 3 : 1.2)), [v.x - v.r * 1.4, v.y - v.r * 1.4, v.x + v.r * 1.4, v.y + v.r * 1.4], { color: stem ? "rgba(214,120,165,0.35)" : "rgba(214,140,180,0.22)", ang: rng.next() * TAU, spread: TAU, len: 40, w: 1.4, amp: 3 });
    const nf = Math.round((v.r * v.r) / 1400);
    for (let i = 0; i < nf; i++) {
      const a = rng.next() * TAU;
      const d = Math.sqrt(rng.next()) * v.r;
      hNuc(ctx, v.x + Math.cos(a) * d * ecc, v.y + Math.sin(a) * d, 7, 2.6, rng.next() * TAU, rng, { tone: 0.8 });
    }
    if (!stem && rng.next() < 0.5) {
      const x = v.x + (rng.next() - 0.5) * v.r * 0.6;
      const y = v.y + (rng.next() - 0.5) * v.r * 0.6;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, TAU);
      ctx.fillStyle = "rgba(246,232,240,0.95)";
      ctx.fill();
      granules(ctx, x, y, 9, 8, 1.8, "rgba(255,255,255,0.9)", rng);
      hNuc(ctx, x + 3, y, 5, 4.8, 0, rng, { tone: 0.6 });
    }
    if (stem) {
      vessel(ctx, v.x - 55, v.y - 10, 32, rng, 16, "rgba(215,122,166,0.9)");
      vessel(ctx, v.x + 60, v.y + 25, 44, rng, 6, "rgba(215,122,166,0.85)");
    }
    const nc = Math.max(2, Math.round(v.r / (stem ? 30 : 18)));
    for (let i = 0; i < nc; i++) {
      const a = rng.next() * TAU;
      const p = shapePoint(v.x, v.y, v.r - 22, offs, a, rot, ecc);
      vessel(ctx, p[0], p[1], 11 + rng.next() * 8, rng, 1.5);
    }
    ctx.restore();
    // núcleos del sincitiotrofoblasto y nudos sincitiales
    const per = TAU * v.r * ecc;
    const nn = Math.round(per / 11);
    for (let i = 0; i < nn; i++) {
      const a = (i / nn) * TAU + rng.next() * 0.02;
      const p = shapePoint(v.x, v.y, v.r - 4.5, offs, a, rot, ecc);
      if (rng.next() < 0.8) hNuc(ctx, p[0], p[1], 4.2, 3, a + rot, rng, { tone: 0.92 });
    }
    const knots = stem ? 1 : 1 + rng.int(2);
    for (let k = 0; k < knots; k++) {
      const a = rng.next() * TAU;
      const p = shapePoint(v.x, v.y, v.r + 6, offs, a, rot, ecc);
      blob(ctx, p[0], p[1], 17, rng, 0.2, 10);
      ctx.fillStyle = "#b47cae";
      ctx.fill();
      for (let i = 0; i < 10; i++) hNuc(ctx, p[0] + (rng.next() - 0.5) * 22, p[1] + (rng.next() - 0.5) * 22, 4.2, 3.6, rng.next() * TAU, rng, { tone: 0.95 });
    }
    if (rng.next() < 0.15) {
      const a = rng.next() * TAU;
      const p = shapePoint(v.x, v.y, v.r, offs, a, rot, ecc);
      blob(ctx, p[0], p[1], v.r * 0.4, rng, 0.25, 10);
      ctx.fillStyle = "rgba(230,140,184,0.85)";
      ctx.fill();
    }
  });
  finish(ctx, rng);
}

/* ==========================================================================
 * 16. Diente: esmalte y dentina (corte desgastado)
 * ========================================================================== */

function drawDiente(ctx: Ctx, rng: Rng) {
  const ph = rng.next() * TAU;
  const dej = (x: number) => 400 + 30 * Math.sin(x / 400 + ph) + 22 * Math.abs(Math.sin(x / 55 + ph));
  // dentina
  tissueBackground(ctx, rng, "#e8dcc5", ["170,140,100", "140,120,90", "255,250,235"]);
  // líneas incrementales de von Ebner
  for (let k = 0; k < 14; k++) {
    const y0 = 520 + k * 80 + rng.next() * 20;
    ctx.beginPath();
    for (let x = -20; x <= FIELD + 20; x += 20) {
      const y = y0 + 20 * Math.sin(x / 400 + ph);
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(160,130,95,0.12)";
    ctx.stroke();
  }
  // túbulos dentinarios en S
  ctx.lineCap = "round";
  for (let x0 = -120; x0 < FIELD + 120; x0 += 7 + rng.next() * 3) {
    const amp = 45 + rng.next() * 10;
    ctx.beginPath();
    let first = true;
    for (let y = dej(x0) + 2; y < FIELD + 20; y += 8) {
      const t = (y - 400) / 1200;
      const x = x0 + amp * Math.sin(t * Math.PI * 1.6) + (y - 400) * 0.06;
      if (first) {
        ctx.moveTo(x, y);
        first = false;
      } else ctx.lineTo(x, y);
    }
    ctx.lineWidth = 1 + rng.next() * 0.6;
    ctx.strokeStyle = `rgba(70,50,35,${0.4 + rng.next() * 0.25})`;
    ctx.stroke();
    // ramificaciones terminales cerca del límite amelodentinario
    if (rng.next() < 0.4) {
      const y = dej(x0) + 10;
      ctx.beginPath();
      ctx.moveTo(x0, y + 25);
      ctx.lineTo(x0 + (rng.next() - 0.5) * 16, y);
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }
  // dentina interglobular
  for (let i = 0; i < 26; i++) {
    const x = rng.next() * FIELD;
    const y = dej(x) + 50 + rng.next() * 80;
    blob(ctx, x, y, 12 + rng.next() * 16, rng, 0.35, 8);
    ctx.fillStyle = "rgba(90,70,50,0.35)";
    ctx.fill();
  }
  // esmalte
  ctx.save();
  bandPath(ctx, () => -40, dej);
  ctx.fillStyle = "#d9d3c6";
  ctx.fill();
  ctx.clip();
  for (let x = -40; x < FIELD + 40; x += 5) {
    ctx.beginPath();
    for (let y = -20; y < 500; y += 10) {
      const xx = x + 6 * Math.sin(y / 30 + x * 0.05) + y * 0.08;
      if (y === -20) ctx.moveTo(xx, y);
      else ctx.lineTo(xx, y);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(120,110,95,0.16)";
    ctx.stroke();
  }
  for (let k = 0; k < 10; k++) {
    const x0 = -300 + k * 220 + rng.next() * 40;
    ctx.beginPath();
    ctx.moveTo(x0, -20);
    ctx.quadraticCurveTo(x0 + 120, 200, x0 + 320, 480);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(140,100,60,0.3)";
    ctx.stroke();
  }
  // penachos del esmalte
  for (let x = 40 + rng.next() * 60; x < FIELD; x += 120 + rng.next() * 100) {
    const y = dej(x);
    for (let b = 0; b < 5; b++) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rng.next() - 0.5) * 30, y - 40, x + (rng.next() - 0.5) * 50, y - 70 - rng.next() * 40);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "rgba(90,70,50,0.35)";
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.beginPath();
  for (let x = -20; x <= FIELD + 20; x += 6) {
    if (x === -20) ctx.moveTo(x, dej(x));
    else ctx.lineTo(x, dej(x));
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(110,85,60,0.6)";
  ctx.stroke();
  finish(ctx, rng, "160,130,100", "130,120,110");
}

/* ==========================================================================
 * Catálogo
 * ========================================================================== */

const HE = "Hematoxilina-eosina (H&E)";

export const HISTOLOGIA: Specimen[] = [
  {
    id: "epitelio-plano-estratificado",
    name: "Epitelio plano estratificado",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "odontologia", "veterinaria", "enfermeria", "tecnologia-medica", "terapia-fisica"],
    level: 1,
    hint: "Muchas capas de células: basales cúbicas y oscuras, superficiales aplanadas.",
    explanation: "Epitelio plano estratificado no queratinizado (esófago, mucosa oral): las células basales proliferan y maduran hasta aplanarse en superficie. Protege frente a la abrasión; en la piel se agrega una capa de queratina.",
    slideTint: "#d98bb2",
    minMag: 10,
    draw: drawEpitelioPlano
  },
  {
    id: "epitelio-cilindrico",
    name: "Epitelio cilíndrico simple con células caliciformes",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "nutricion", "odontologia", "veterinaria", "tecnologia-medica"],
    level: 1,
    hint: "Una sola capa de células altas con núcleos basales alineados y células claras en copa.",
    explanation: "Vellosidad intestinal revestida por enterocitos con ribete en cepillo (microvellosidades para la absorción) y células caliciformes que secretan moco. El eje de la vellosidad contiene un vaso quilífero que absorbe las grasas.",
    slideTint: "#d58ab0",
    minMag: 10,
    draw: drawIntestino
  },
  {
    id: "epitelio-respiratorio",
    name: "Epitelio pseudoestratificado cilíndrico ciliado",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "odontologia", "veterinaria", "enfermeria", "tecnologia-medica"],
    level: 2,
    hint: "Núcleos a distintas alturas, cilios en la superficie y membrana basal gruesa.",
    explanation: "Epitelio respiratorio de la tráquea: todas las células tocan la membrana basal aunque los núcleos parezcan en varias capas. Cilios y células caliciformes forman el aparato mucociliar, que el tabaco daña y puede reemplazar por metaplasia escamosa.",
    slideTint: "#d999bb",
    minMag: 40,
    draw: drawRespiratorio
  },
  {
    id: "cartilago-hialino",
    name: "Cartílago hialino",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "terapia-fisica", "veterinaria", "tecnologia-medica", "odontologia"],
    level: 1,
    hint: "Matriz lisa lila con condrocitos dentro de lagunas, agrupados de 2 a 4.",
    explanation: "Cartílago hialino: condrocitos en lagunas formando grupos isógenos dentro de una matriz basófila rica en colágeno II y proteoglicanos, rodeada de pericondrio. Es avascular, por eso el cartílago articular repara muy poco tras una lesión.",
    slideTint: "#b9a0cc",
    minMag: 10,
    draw: drawCartilago
  },
  {
    id: "hueso-compacto",
    name: "Hueso compacto: osteonas (sistemas de Havers)",
    area: "histologia",
    stain: "Hueso desgastado",
    careers: ["medicina", "biologia", "odontologia", "terapia-fisica", "veterinaria", "tecnologia-medica", "nutricion"],
    level: 1,
    hint: "Anillos concéntricos alrededor de un conducto central, con lagunas oscuras y canalículos.",
    explanation: "Osteonas: laminillas concéntricas alrededor del conducto de Havers (vasos y nervios), con osteocitos en lagunas comunicados por canalículos. Los conductos de Volkmann conectan osteonas vecinas; la remodelación constante permite reparar fracturas.",
    slideTint: "#b8a68c",
    minMag: 10,
    draw: drawHueso
  },
  {
    id: "musculo-esqueletico",
    name: "Músculo esquelético",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "terapia-fisica", "veterinaria", "enfermeria", "tecnologia-medica", "nutricion", "odontologia"],
    level: 1,
    hint: "Fibras largas, paralelas, con estriación transversal y núcleos en la periferia.",
    explanation: "Músculo estriado esquelético: fibras multinucleadas con núcleos periféricos bajo el sarcolema y bandas A e I por la disposición de actina y miosina. Es de contracción voluntaria; los núcleos centrales sugieren regeneración o miopatía.",
    slideTint: "#cf6f9a",
    minMag: 10,
    draw: drawEsqueletico
  },
  {
    id: "musculo-cardiaco",
    name: "Músculo cardíaco",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "terapia-fisica", "veterinaria", "enfermeria", "tecnologia-medica"],
    level: 2,
    hint: "Fibras ramificadas con un núcleo central y líneas oscuras transversales escalonadas.",
    explanation: "Cardiomiocitos ramificados con núcleo central, halo perinuclear y discos intercalares, que contienen uniones comunicantes para la contracción sincrónica del miocardio. No se regeneran: el infarto deja una cicatriz fibrosa.",
    slideTint: "#d47ea6",
    minMag: 40,
    draw: drawCardiaco
  },
  {
    id: "musculo-liso",
    name: "Músculo liso",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "terapia-fisica", "veterinaria", "obstetricia", "tecnologia-medica"],
    level: 2,
    hint: "Células fusiformes sin estrías con núcleos centrales alargados en forma de cigarro.",
    explanation: "Músculo liso en cortes longitudinal y transversal: células fusiformes con un núcleo central alargado (en sacacorchos si están contraídas) y sin estriaciones. Forma la pared de vísceras, vasos y el miometrio; su contracción es involuntaria.",
    slideTint: "#dc94b6",
    minMag: 40,
    draw: drawLiso
  },
  {
    id: "neurona-motora",
    name: "Neurona motora del asta anterior",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "terapia-fisica", "veterinaria", "tecnologia-medica"],
    level: 2,
    hint: "Célula grande multipolar con núcleo claro, nucléolo prominente y grumos basófilos.",
    explanation: "Motoneurona de la médula espinal: soma grande con núcleo vesicular, nucléolo evidente y cuerpos de Nissl (retículo endoplásmico rugoso), ausentes en el cono axónico. Su degeneración causa parálisis flácida, como en la poliomielitis o la ELA.",
    slideTint: "#c79bc4",
    minMag: 40,
    draw: drawNeurona
  },
  {
    id: "higado",
    name: "Hígado: lobulillo hepático",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "nutricion", "veterinaria", "enfermeria", "tecnologia-medica"],
    level: 1,
    hint: "Cordones de hepatocitos que irradian desde una vena central, separados por sinusoides.",
    explanation: "Lobulillo hepático clásico: cordones de hepatocitos poligonales (algunos binucleados) dispuestos radialmente hacia la vena central, con sinusoides entre ellos y espacios porta (vena, arteria y conducto biliar) en la periferia. El daño centrolobulillar es típico de la isquemia y del paracetamol.",
    slideTint: "#d98aae",
    minMag: 10,
    draw: drawHigado
  },
  {
    id: "glomerulo",
    name: "Riñón: glomérulo y túbulos",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "veterinaria", "enfermeria", "tecnologia-medica"],
    level: 2,
    hint: "Ovillo redondo de capilares rodeado por un espacio claro, entre túbulos cortados.",
    explanation: "Corteza renal: corpúsculo renal con glomérulo y cápsula de Bowman (espacio urinario), túbulos contorneados proximales muy eosinófilos con ribete en cepillo y distales más claros; junto al polo vascular, la mácula densa. El glomérulo filtra el plasma: su daño produce proteinuria y hematuria.",
    slideTint: "#d78fb3",
    minMag: 10,
    draw: drawGlomerulo
  },
  {
    id: "alveolos",
    name: "Pulmón: alvéolos",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "veterinaria", "terapia-fisica", "enfermeria", "tecnologia-medica"],
    level: 1,
    hint: "Red de tabiques finos que delimitan espacios aéreos vacíos, como un encaje.",
    explanation: "Parénquima pulmonar: alvéolos separados por tabiques delgados con capilares, neumocitos tipo I (planos) y tipo II (productores de surfactante), además de macrófagos alveolares. La delgada barrera alveolocapilar permite el intercambio gaseoso; en el enfisema los tabiques se destruyen.",
    slideTint: "#e3aac6",
    minMag: 10,
    draw: drawAlveolos
  },
  {
    id: "tiroides",
    name: "Tiroides: folículos con coloide",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "nutricion", "veterinaria", "tecnologia-medica"],
    level: 2,
    hint: "Esferas llenas de material rosado homogéneo, revestidas por una capa de células cúbicas.",
    explanation: "Folículos tiroideos revestidos por epitelio cúbico simple y llenos de coloide (tiroglobulina); las vacuolas de reabsorción indican actividad. Entre folículos hay células C productoras de calcitonina. La deficiencia de yodo produce bocio.",
    slideTint: "#de8db5",
    minMag: 10,
    draw: drawTiroides
  },
  {
    id: "tejido-adiposo",
    name: "Tejido adiposo unilocular",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "nutricion", "veterinaria", "enfermeria", "tecnologia-medica", "terapia-fisica"],
    level: 1,
    hint: "Grandes espacios vacíos poligonales con membranas finas y núcleos aplastados al borde.",
    explanation: "Adipocitos uniloculares: una gran gota de lípido (disuelta en el procesamiento) desplaza el núcleo a la periferia en 'anillo de sello'. Almacena energía, aísla y secreta hormonas como la leptina; aumenta en número y tamaño en la obesidad.",
    slideTint: "#e9c2d4",
    minMag: 10,
    draw: drawAdiposo
  },
  {
    id: "vellosidad-placentaria",
    name: "Vellosidades coriónicas (placenta)",
    area: "histologia",
    stain: HE,
    careers: ["medicina", "biologia", "obstetricia", "veterinaria", "enfermeria", "tecnologia-medica"],
    level: 3,
    hint: "Cortes de vellosidades con borde de núcleos oscuros, capilares fetales y sangre materna alrededor.",
    explanation: "Placenta a término: vellosidades revestidas por sincitiotrofoblasto (con nudos sincitiales), estroma con capilares fetales y células de Hofbauer, bañadas por sangre materna del espacio intervelloso. Es el sitio de intercambio materno-fetal; la maduración anormal se asocia a preeclampsia y restricción del crecimiento.",
    slideTint: "#cf8fbd",
    minMag: 10,
    draw: drawPlacenta
  },
  {
    id: "diente-esmalte",
    name: "Diente: dentina con túbulos dentinarios",
    area: "histologia",
    stain: "Corte desgastado (sin tinción)",
    careers: ["medicina", "biologia", "odontologia", "veterinaria", "tecnologia-medica"],
    level: 3,
    hint: "Finas líneas paralelas en S que parten del límite festoneado con el esmalte.",
    explanation: "Dentina con túbulos dentinarios que alojan las prolongaciones de los odontoblastos y siguen un trayecto en S desde la pulpa hasta el límite amelodentinario; arriba, el esmalte con prismas y estrías de Retzius. La exposición de los túbulos explica la hipersensibilidad dentinaria.",
    slideTint: "#cbbd9f",
    minMag: 10,
    draw: drawDiente
  }
];
