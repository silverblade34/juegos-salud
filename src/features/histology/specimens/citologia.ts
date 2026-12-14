import type { Rng } from "@/core/rng";
import type { Specimen } from "./types";
import { FIELD, C, TAU, blob, granules, radial } from "./primitives";
import { type Pt, mix, soft, roundPoly, pointInPoly, voronoi, shrink, fibers, finish } from "./histologia";

/* ==========================================================================
 * Helpers de citología (Papanicolaou)
 * ========================================================================== */

type Ctx = CanvasRenderingContext2D;
type Kind = "sup" | "int" | "para";

const SUP = ["#f1a7a0", "#f3b3a3", "#eea2a9", "#f5bfae", "#f0ad96"];
const INT = ["#9fd0c8", "#a8cfd8", "#93c4c0", "#b2d6cf", "#a3c9d6"];
const PARA = ["#6fa9b4", "#7ab2b0", "#5f9eae", "#78a8bd"];

function papBackground(ctx: Ctx, rng: Rng, base = "#f1f2ee") {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 40; i++) soft(ctx, rng.next() * FIELD, rng.next() * FIELD, 120 + rng.next() * 280, rng.pick(["200,220,215", "235,205,205", "255,255,255"]), 0.12);
  // hebras de moco
  fibers(ctx, rng, 26, [0, 0, FIELD, FIELD], { color: "rgba(170,195,205,0.16)", ang: rng.next() * TAU, spread: 1.2, len: 420, w: 14, amp: 30 });
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rng.next() > 0.5 ? "rgba(120,130,140,0.12)" : "rgba(200,140,150,0.1)";
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.6 + rng.next() * 1.6, 0, TAU);
    ctx.fill();
  }
}

/** Núcleo con hematoxilina de Harris (azul oscuro) */
function papNuc(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot: number, rng: Rng, o: { dark?: number; wob?: number; coarse?: boolean; color?: [string, string] } = {}) {
  const t = o.dark ?? 0.4;
  const [a, b] = o.color ?? ["#7f86b0", "#2a2550"];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, ry / rx);
  blob(ctx, 0, 0, rx, rng, o.wob ?? 0.06, 12);
  ctx.fillStyle = radial(ctx, 0, 0, rx, [[0, mix(a, b, t)], [0.8, mix(a, b, Math.min(1, t + 0.15))], [1, mix(a, b, Math.min(1, t + 0.35))]]);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(30,25,60,0.6)";
  ctx.stroke();
  ctx.clip();
  const n = Math.round(8 + rx * rx * 0.18);
  ctx.globalAlpha = o.coarse ? 0.75 : 0.4;
  granules(ctx, 0, 0, rx, n, Math.max(0.8, rx * (o.coarse ? 0.14 : 0.08)), "#16122e", rng);
  ctx.globalAlpha = 0.25;
  granules(ctx, 0, 0, rx * 0.9, Math.round(n * 0.4), Math.max(0.7, rx * 0.07), "#d0d6ee", rng);
  ctx.restore();
}

interface SquameOpts { fill?: string; edge?: string; nuc?: boolean; nucR?: number; alpha?: number }
interface Squame { poly: Pt[]; nx: number; ny: number; r: number }

function polyFor(x: number, y: number, r: number, rng: Rng, kind: Kind): Pt[] {
  if (kind === "para") {
    const n = 14;
    const e = 1 + rng.next() * 0.3;
    const rot = rng.next() * TAU;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      const rr = r * (0.94 + rng.next() * 0.1);
      const lx = Math.cos(a) * rr * e;
      const ly = Math.sin(a) * rr;
      return [x + lx * Math.cos(rot) - ly * Math.sin(rot), y + lx * Math.sin(rot) + ly * Math.cos(rot)] as Pt;
    });
  }
  const n = 5 + rng.int(4);
  const e = 1 + rng.next() * 0.35;
  const rot = rng.next() * TAU;
  const angs = Array.from({ length: n }, (_, i) => (i / n) * TAU + (rng.next() - 0.5) * (TAU / n) * 0.6);
  return angs.map((a) => {
    const rr = r * (0.75 + rng.next() * 0.42);
    const lx = Math.cos(a) * rr * e;
    const ly = Math.sin(a) * rr;
    return [x + lx * Math.cos(rot) - ly * Math.sin(rot), y + lx * Math.sin(rot) + ly * Math.cos(rot)] as Pt;
  });
}

/** Célula escamosa plana con bordes plegados */
function squame(ctx: Ctx, x: number, y: number, r: number, rng: Rng, kind: Kind, o: SquameOpts = {}): Squame {
  const poly = polyFor(x, y, r, rng, kind);
  const fill = o.fill ?? rng.pick(kind === "sup" ? SUP : kind === "int" ? INT : PARA);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = o.alpha ?? (kind === "para" ? 0.85 : 0.72);
  roundPoly(ctx, poly, kind === "para" ? 0.5 : 0.18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.18;
  granules(ctx, x, y, r * 1.1, Math.round(r * 0.8), 1.6, "#ffffff", rng);
  // pliegue del borde
  if (kind !== "para" && rng.next() < 0.6) {
    const i = rng.int(poly.length);
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const k = 0.12 + rng.next() * 0.14;
    const a2: Pt = [a[0] + (x - a[0]) * k, a[1] + (y - a[1]) * k];
    const b2: Pt = [b[0] + (x - b[0]) * k, b[1] + (y - b[1]) * k];
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(b2[0], b2[1]);
    ctx.quadraticCurveTo((a2[0] + b2[0]) / 2 + (rng.next() - 0.5) * 20, (a2[1] + b2[1]) / 2 + (rng.next() - 0.5) * 20, a2[0], a2[1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = o.edge ?? "rgba(90,90,110,0.6)";
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = o.edge ?? (kind === "sup" ? "rgba(190,100,100,0.6)" : "rgba(70,120,125,0.6)");
  roundPoly(ctx, poly, kind === "para" ? 0.5 : 0.18);
  ctx.stroke();
  ctx.restore();
  const nx = x + (rng.next() - 0.5) * r * 0.12;
  const ny = y + (rng.next() - 0.5) * r * 0.12;
  if (o.nuc !== false) {
    if (kind === "sup") papNuc(ctx, nx, ny, o.nucR ?? 5 + rng.next() * 1.5, (o.nucR ?? 5) * 0.95, 0, rng, { dark: 0.95 });
    else if (kind === "int") {
      const nr = o.nucR ?? 12 + rng.next() * 2;
      papNuc(ctx, nx, ny, nr, nr * (0.8 + rng.next() * 0.15), rng.next() * TAU, rng, { dark: 0.3 });
    } else {
      const nr = o.nucR ?? 14 + rng.next() * 3;
      papNuc(ctx, nx, ny, nr, nr * 0.9, rng.next() * TAU, rng, { dark: 0.4 });
    }
  }
  return { poly, nx, ny, r };
}

function papNeutrophil(ctx: Ctx, x: number, y: number, rng: Rng) {
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, TAU);
  ctx.fillStyle = "rgba(195,205,212,0.55)";
  ctx.fill();
  const n = 3 + rng.int(2);
  for (let i = 0; i < n; i++) {
    const a = rng.next() * TAU;
    papNuc(ctx, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 4.6, 4, 0, rng, { dark: 0.8 });
  }
}

function lactobacilli(ctx: Ctx, rng: Rng, n: number) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(80,100,150,0.7)";
  for (let i = 0; i < n; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const a = rng.next() * TAU;
    const L = 12 + rng.next() * 18;
    ctx.lineWidth = 2.4 + rng.next() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
    ctx.stroke();
  }
  ctx.restore();
}

/** Siembra células escamosas de fondo evitando zonas */
function scatterSquames(ctx: Ctx, rng: Rng, n: number, mixSup: number, avoid: { x: number; y: number; r: number }[] = [], rMin = 70, rMax = 98) {
  const out: Squame[] = [];
  let tries = 0;
  while (out.length < n && tries < n * 20) {
    tries++;
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (avoid.some((a) => Math.hypot(a.x - x, a.y - y) < a.r)) continue;
    out.push(squame(ctx, x, y, rMin + rng.next() * (rMax - rMin), rng, rng.next() < mixSup ? "sup" : "int"));
  }
  return out;
}

/* ---------------------------------------------------- células especiales */

function koilocyte(ctx: Ctx, x: number, y: number, rng: Rng) {
  const kind: Kind = rng.next() < 0.6 ? "int" : "sup";
  const s = squame(ctx, x, y, 85 + rng.next() * 12, rng, kind, { nuc: false, alpha: 0.85, fill: kind === "sup" ? "#ec9a8c" : "#8cc3bb" });
  // halo perinuclear amplio y nítido
  const hr = s.r * (0.45 + rng.next() * 0.1);
  const hx = x + (rng.next() - 0.5) * 14;
  const hy = y + (rng.next() - 0.5) * 14;
  blob(ctx, hx, hy, hr, rng, 0.12, 12);
  ctx.fillStyle = "rgba(250,251,249,0.97)";
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = kind === "sup" ? "rgba(200,95,85,0.75)" : "rgba(55,120,118,0.75)";
  ctx.stroke();
  // núcleo agrandado, hipercromático e irregular (a veces binucleado)
  const bin = rng.next() < 0.35;
  const nr = 15 + rng.next() * 3;
  if (bin) {
    papNuc(ctx, hx - nr * 0.7, hy, nr * 0.85, nr * 0.75, rng.next(), rng, { dark: 0.85, wob: 0.18, coarse: true });
    papNuc(ctx, hx + nr * 0.75, hy + 3, nr * 0.85, nr * 0.75, rng.next(), rng, { dark: 0.85, wob: 0.18, coarse: true });
  } else papNuc(ctx, hx, hy, nr, nr * 0.8, rng.next() * TAU, rng, { dark: 0.85, wob: 0.2, coarse: true });
}

function hsilCell(ctx: Ctx, x: number, y: number, rng: Rng) {
  const r = 20 + rng.next() * 8;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  blob(ctx, x, y, r, rng, 0.15, 10);
  ctx.fillStyle = mix("#6fa6b4", "#86b6bf", rng.next(), 0.85);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(50,90,100,0.6)";
  ctx.stroke();
  ctx.restore();
  const nr = r * (0.66 + rng.next() * 0.12);
  papNuc(ctx, x + (rng.next() - 0.5) * 4, y + (rng.next() - 0.5) * 4, nr, nr * (0.75 + rng.next() * 0.2), rng.next() * TAU, rng, { dark: 0.85, wob: 0.16, coarse: true, color: ["#4f4a86", "#15102e"] });
}

function clueCover(ctx: Ctx, s: Squame, rng: Rng) {
  const [cx, cy] = [s.nx, s.ny];
  const big = s.poly.map(([x, y]) => [cx + (x - cx) * 1.06, cy + (y - cy) * 1.06] as Pt);
  ctx.save();
  ctx.fillStyle = "rgba(55,65,105,0.6)";
  const n = Math.round(s.r * s.r * 0.55);
  for (let i = 0; i < n; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * s.r * 1.25;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (!pointInPoly(x, y, big)) continue;
    ctx.fillRect(x, y, 1.6 + rng.next() * 1.2, 1.4 + rng.next());
  }
  ctx.restore();
}

function hyphaPath(rng: Rng, x0: number, y0: number, a0: number, len: number): Pt[] {
  const pts: Pt[] = [[x0, y0]];
  let a = a0;
  let x = x0;
  let y = y0;
  let L = 0;
  while (L < len) {
    const seg = 30 + rng.next() * 16;
    a += (rng.next() - 0.5) * 0.35;
    x += Math.cos(a) * seg;
    y += Math.sin(a) * seg;
    pts.push([x, y]);
    L += seg;
  }
  return pts;
}

function drawHypha(ctx: Ctx, pts: Pt[], rng: Rng) {
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const a = Math.atan2(by - ay, bx - ax);
    const L = Math.hypot(bx - ax, by - ay);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(L / 2, 0, L / 2 + 1, 3.6, 0, 0, TAU);
    ctx.fillStyle = "rgba(168,86,112,0.82)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(110,50,70,0.8)";
    ctx.stroke();
    ctx.restore();
    // blastoconidias en algunas constricciones
    if (rng.next() < 0.2) {
      for (let k = 0; k < 2 + rng.int(3); k++) {
        const ba = a + Math.PI / 2 * (rng.next() < 0.5 ? 1 : -1) + (rng.next() - 0.5) * 0.8;
        ctx.beginPath();
        ctx.ellipse(bx + Math.cos(ba) * (7 + k * 2), by + Math.sin(ba) * (7 + k * 2), 4.2, 3, ba, 0, TAU);
        ctx.fillStyle = "rgba(160,80,105,0.85)";
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function trichomonad(ctx: Ctx, x: number, y: number, rng: Rng, s = 1) {
  const a = rng.next() * TAU;
  const L = (60 + rng.next() * 25) * s;
  const W = (40 + rng.next() * 14) * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(L * 0.5, 0);
  ctx.bezierCurveTo(L * 0.5, -W * 0.62, -L * 0.1, -W * 0.6, -L * 0.42, -W * 0.15);
  ctx.quadraticCurveTo(-L * 0.55, 0, -L * 0.42, W * 0.15);
  ctx.bezierCurveTo(-L * 0.1, W * 0.6, L * 0.5, W * 0.62, L * 0.5, 0);
  ctx.closePath();
  ctx.fillStyle = "rgba(118,150,138,0.92)";
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(60,85,75,0.8)";
  ctx.stroke();
  ctx.save();
  ctx.clip();
  granules(ctx, 0, 0, W * 0.5, 14, 1.5, "rgba(200,80,90,0.6)", rng);
  granules(ctx, 0, 0, W * 0.5, 30, 1.2, "rgba(90,110,100,0.3)", rng);
  ctx.restore();
  // núcleo excéntrico, pálido y alargado
  ctx.beginPath();
  ctx.ellipse(L * 0.2, (rng.next() - 0.5) * 4, 10 * s, 4.6 * s, 0.2, 0, TAU);
  ctx.fillStyle = "rgba(200,215,210,0.9)";
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(50,70,80,0.8)";
  ctx.stroke();
  ctx.fillStyle = "rgba(70,90,110,0.35)";
  ctx.fill();
  if (rng.next() < 0.4) {
    ctx.strokeStyle = "rgba(90,110,100,0.6)";
    ctx.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(L * 0.48, 0);
      ctx.quadraticCurveTo(L * 0.7, (k - 1) * 10, L * 0.85, (k - 1) * 18 + (rng.next() - 0.5) * 6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ==========================================================================
 * Dibujos
 * ========================================================================== */

function drawPapNormal(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng);
  scatterSquames(ctx, rng, 58, 0.55, [{ x: C, y: C, r: 110 }]);
  lactobacilli(ctx, rng, 220);
  for (let i = 0; i < 14; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  squame(ctx, C - 30, C + 10, 88, rng, "int");
  squame(ctx, C + 40, C - 20, 84, rng, "sup");
  finish(ctx, rng, "200,150,150", "130,170,170");
}

function drawCoilocitos(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng);
  scatterSquames(ctx, rng, 44, 0.5, [{ x: C, y: C, r: 120 }]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rng.next() * 0.5;
    const d = 380 + rng.next() * 300;
    koilocyte(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rng);
  }
  for (let i = 0; i < 10; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  koilocyte(ctx, C, C, rng);
  finish(ctx, rng, "200,150,150", "130,170,170");
}

function drawHsil(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng);
  scatterSquames(ctx, rng, 34, 0.5, [{ x: C, y: C, r: 200 }]);
  for (let i = 0; i < 18; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  // células displásicas aisladas
  for (let i = 0; i < 6; i++) {
    const a = rng.next() * TAU;
    const d = 330 + rng.next() * 380;
    hsilCell(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rng);
  }
  // agregado sincitial central
  for (let i = 0; i < 30; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * 120;
    hsilCell(ctx, C + Math.cos(a) * d * 1.2, C + Math.sin(a) * d * 0.85, rng);
  }
  finish(ctx, rng, "200,150,150", "130,170,170");
}

function drawEndocervicales(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng);
  scatterSquames(ctx, rng, 30, 0.5, [{ x: C, y: C, r: 300 }, { x: C + 330, y: C + 280, r: 120 }]);
  for (let i = 0; i < 10; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  // lámina en panal de abejas
  const outline: Pt[] = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * TAU;
    const r = 220 * (0.82 + rng.next() * 0.3);
    return [C + Math.cos(a) * r * 1.15, C + Math.sin(a) * r * 0.9] as Pt;
  });
  const pts: Pt[] = [];
  let row = 0;
  for (let y = C - 260; y < C + 260; y += 30, row++)
    for (let x = C - 300 + (row % 2 ? 17 : 0); x < C + 300; x += 34) {
      const px = x + (rng.next() - 0.5) * 4;
      const py = y + (rng.next() - 0.5) * 4;
      if (pointInPoly(px, py, outline)) pts.push([px, py]);
    }
  const polys = voronoi(pts, 34);
  ctx.save();
  roundPoly(ctx, outline, 0.5);
  ctx.clip();
  polys.forEach((p, i) => {
    if (p.length < 3) return;
    roundPoly(ctx, shrink(p, 0.6), 0.15);
    ctx.fillStyle = mix("#c9dfe2", "#bcd6dc", rng.next(), 0.75);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(80,115,135,0.7)";
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha = 0.3;
    granules(ctx, pts[i][0], pts[i][1], 12, 6, 2, "#ffffff", rng);
    ctx.restore();
    papNuc(ctx, pts[i][0], pts[i][1], 7.6, 7.2, 0, rng, { dark: 0.4 });
  });
  ctx.restore();
  // fragmento en empalizada
  ctx.save();
  ctx.translate(C + 330, C + 280);
  ctx.rotate(-0.5 + rng.next() * 0.3);
  for (let i = -7; i < 7; i++) {
    const x = i * 17;
    ctx.beginPath();
    ctx.rect(x - 8, -38, 16, 76);
    ctx.fillStyle = "rgba(196,220,224,0.75)";
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "rgba(80,115,135,0.6)";
    ctx.stroke();
    papNuc(ctx, x, 22, 6.5, 8, 0, rng, { dark: 0.45 });
  }
  ctx.restore();
  finish(ctx, rng, "200,150,150", "130,170,170");
}

function drawCelulasClave(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng, "#eef0ec");
  // película de cocobacilos en el fondo
  ctx.fillStyle = "rgba(70,80,120,0.35)";
  for (let i = 0; i < 26000; i++) ctx.fillRect(rng.next() * FIELD, rng.next() * FIELD, 1.5, 1.3);
  const bg = scatterSquames(ctx, rng, 30, 0.35, [{ x: C, y: C, r: 120 }]);
  bg.forEach((s) => {
    if (rng.next() < 0.3) clueCover(ctx, s, rng);
  });
  for (let i = 0; i < 4; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  const s = squame(ctx, C, C, 92, rng, "int");
  clueCover(ctx, s, rng);
  finish(ctx, rng, "180,170,170", "130,150,170");
}

function drawCandida(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng);
  scatterSquames(ctx, rng, 30, 0.5, [{ x: C, y: C, r: 160 }]);
  for (let i = 0; i < 26; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  // "brocheta": células ensartadas a lo largo de una seudohifa
  const a0 = (rng.next() - 0.5) * 0.6;
  const main = hyphaPath(rng, C - Math.cos(a0) * 620, C - Math.sin(a0) * 620, a0, 1240);
  [-2, -1, 0, 1, 2].forEach((k) => {
    const idx = Math.min(main.length - 1, Math.max(0, Math.round(main.length / 2 + k * 3.4)));
    const [x, y] = main[idx];
    squame(ctx, x + (rng.next() - 0.5) * 20, y + (rng.next() - 0.5) * 20, 66 + rng.next() * 16, rng, rng.next() < 0.5 ? "sup" : "int");
  });
  drawHypha(ctx, main, rng);
  for (let i = 0; i < 4; i++) {
    const p = hyphaPath(rng, rng.next() * FIELD, rng.next() * FIELD, rng.next() * TAU, 300 + rng.next() * 400);
    drawHypha(ctx, p, rng);
    if (rng.next() < 0.7) {
      const j = 2 + rng.int(Math.max(1, p.length - 3));
      drawHypha(ctx, hyphaPath(rng, p[j][0], p[j][1], rng.next() * TAU, 120 + rng.next() * 150), rng);
    }
  }
  finish(ctx, rng, "200,150,150", "130,170,170");
}

function drawTrichomonas(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng);
  const sq = scatterSquames(ctx, rng, 44, 0.45, [{ x: C, y: C, r: 70 }]);
  // pequeños halos perinucleares
  sq.forEach((s) => {
    if (rng.next() < 0.35) {
      ctx.beginPath();
      ctx.arc(s.nx, s.ny, 18, 0, TAU);
      ctx.fillStyle = "rgba(250,250,248,0.6)";
      ctx.fill();
      papNuc(ctx, s.nx, s.ny, 9, 8, 0, rng, { dark: 0.5 });
    }
  });
  for (let i = 0; i < 80; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  for (let i = 0; i < 18; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (Math.hypot(x - C, y - C) < 120) continue;
    trichomonad(ctx, x, y, rng, 0.85 + rng.next() * 0.3);
  }
  trichomonad(ctx, C, C, rng, 1.1);
  finish(ctx, rng, "180,170,170", "130,170,160");
}

function drawBucal(ctx: Ctx, rng: Rng) {
  ctx.fillStyle = "#f4f7fb";
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 30; i++) soft(ctx, rng.next() * FIELD, rng.next() * FIELD, 150 + rng.next() * 250, "190,210,240", 0.12);
  const cells: Squame[] = [];
  const pts: Pt[] = [[C, C]];
  for (let i = 0; i < 400 && pts.length < 30; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (pts.some(([px, py]) => Math.hypot(px - x, py - y) < 150)) continue;
    pts.push([x, y]);
  }
  pts.slice(1).concat([pts[0]]).forEach(([x, y]) => {
    cells.push(squame(ctx, x, y, 88 + rng.next() * 18, rng, "int", { fill: mix("#a9c4ea", "#bcd2f0", rng.next()), edge: "rgba(60,95,165,0.6)", nuc: false, alpha: 0.6 }));
  });
  cells.forEach((s) => {
    papNuc(ctx, s.nx, s.ny, 10 + rng.next() * 2, 8.5, rng.next() * TAU, rng, { dark: 0.6, color: ["#5a7fc8", "#132e78"] });
    // bacterias de la flora oral sobre la célula
    if (rng.next() < 0.6) {
      const a = rng.next() * TAU;
      const d = s.r * 0.45;
      ctx.save();
      ctx.globalAlpha = 0.8;
      granules(ctx, s.nx + Math.cos(a) * d, s.ny + Math.sin(a) * d, 14 + rng.next() * 14, 50, 1.3, "#1f3f8a", rng);
      ctx.restore();
    }
  });
  ctx.fillStyle = "rgba(31,63,138,0.6)";
  for (let i = 0; i < 1400; i++) ctx.fillRect(rng.next() * FIELD, rng.next() * FIELD, 1.8, 1.8);
  finish(ctx, rng, "150,170,210", "120,140,200");
}

function drawAtrofica(ctx: Ctx, rng: Rng) {
  papBackground(ctx, rng, "#efefea");
  // fondo granular (diátesis atrófica)
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = rng.next() > 0.5 ? "rgba(150,150,170,0.3)" : "rgba(200,150,160,0.25)";
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.8 + rng.next() * 2.2, 0, TAU);
    ctx.fill();
  }
  const placed: Pt[] = [];
  for (let i = 0; i < 900 && placed.length < 110; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (Math.hypot(x - C, y - C) < 150) continue;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 70)) continue;
    placed.push([x, y]);
    squame(ctx, x, y, 32 + rng.next() * 12, rng, "para");
  }
  for (let i = 0; i < 4; i++) squame(ctx, rng.next() * FIELD, rng.next() * FIELD, 80, rng, "int");
  // "blue blobs": células parabasales degeneradas
  for (let i = 0; i < 10; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    blob(ctx, x, y, 12 + rng.next() * 8, rng, 0.25, 9);
    ctx.fillStyle = "rgba(60,80,140,0.75)";
    ctx.fill();
  }
  for (let i = 0; i < 16; i++) papNeutrophil(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
  // lámina de parabasales en el centro
  const sheet = 13;
  for (let i = 0; i < sheet; i++) {
    const a = (i / sheet) * TAU * 2.1;
    const d = i === 0 ? 0 : 38 + (i / sheet) * 70;
    squame(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, 34 + rng.next() * 8, rng, "para");
  }
  finish(ctx, rng, "150,170,190", "130,150,170");
}

/* ==========================================================================
 * Catálogo
 * ========================================================================== */

const PAP = "Papanicolaou";

export const CITOLOGIA: Specimen[] = [
  {
    id: "pap-normal",
    name: "Citología cervicovaginal normal",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico", "enfermeria", "biologia"],
    level: 1,
    hint: "Células planas grandes: rosadas con núcleo picnótico y celestes con núcleo vesicular.",
    explanation: "Frotis normal con células escamosas superficiales (eosinófilas, núcleo picnótico) e intermedias (cianófilas, núcleo vesicular), con lactobacilos de la flora normal. Es la referencia para el tamizaje del cáncer de cuello uterino.",
    slideTint: "#e3a7a6",
    minMag: 10,
    draw: drawPapNormal
  },
  {
    id: "coilocitos",
    name: "Coilocitos (VPH)",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico", "enfermeria"],
    level: 2,
    hint: "Gran halo claro y nítido alrededor de un núcleo agrandado, oscuro e irregular.",
    explanation: "Coilocitos: cavitación perinuclear bien delimitada con citoplasma condensado en la periferia y núcleo atípico, a veces binucleado. Son el efecto citopático del virus del papiloma humano y se informan como lesión intraepitelial de bajo grado (LSIL).",
    slideTint: "#d8a8a4",
    minMag: 40,
    draw: drawCoilocitos
  },
  {
    id: "lesion-alto-grado",
    name: "Lesión intraepitelial escamosa de alto grado (HSIL)",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico"],
    level: 3,
    hint: "Células pequeñas con núcleo grande e hipercromático y poco citoplasma, en grupos apiñados.",
    explanation: "HSIL: células de tipo parabasal con relación núcleo/citoplasma muy alta, cromatina gruesa y contornos nucleares irregulares, aisladas o en agregados sincitiales. Corresponde a NIC 2-3 y requiere colposcopia y biopsia.",
    slideTint: "#8fb3bd",
    minMag: 40,
    draw: drawHsil
  },
  {
    id: "celulas-endocervicales",
    name: "Células endocervicales en panal de abejas",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico", "enfermeria"],
    level: 2,
    hint: "Lámina plana de células poligonales iguales, con núcleos redondos regularmente espaciados.",
    explanation: "Células endocervicales cilíndricas vistas de frente (panal de abejas) y de perfil (empalizada), con núcleos basales uniformes y citoplasma mucinoso. Su presencia indica que se muestreó la zona de transformación, criterio de calidad de la muestra.",
    slideTint: "#b6cfd6",
    minMag: 40,
    draw: drawEndocervicales
  },
  {
    id: "celulas-clave",
    name: "Células clave (vaginosis bacteriana)",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico", "enfermeria", "biologia"],
    level: 2,
    hint: "Células escamosas cubiertas de cocobacilos que borran sus bordes; fondo granular sin lactobacilos.",
    explanation: "Células clave: escamosas tapizadas por cocobacilos (Gardnerella vaginalis y anaerobios) que ocultan el borde celular, con desaparición de lactobacilos. Es uno de los criterios de Amsel para vaginosis bacteriana.",
    slideTint: "#a9b3c4",
    minMag: 40,
    draw: drawCelulasClave
  },
  {
    id: "candida-pap",
    name: "Candida en citología",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico", "enfermeria", "biologia"],
    level: 2,
    hint: "Filamentos segmentados rosado-grisáceos que atraviesan células alineadas como en una brocheta.",
    explanation: "Seudohifas y blastoconidias de Candida, que ensartan células escamosas en 'brocheta'. Se asocian a vulvovaginitis candidiásica con flujo blanco grumoso, más frecuente en el embarazo, la diabetes y tras antibióticos.",
    slideTint: "#d3a5b1",
    minMag: 40,
    draw: drawCandida
  },
  {
    id: "trichomonas-pap",
    name: "Trichomonas vaginalis",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico", "enfermeria", "biologia"],
    level: 2,
    hint: "Organismos piriformes gris verdosos con núcleo pálido excéntrico y gránulos rojos.",
    explanation: "Trichomonas vaginalis: protozoo piriforme de 15–30 µm, gris verdoso, con núcleo excéntrico y gránulos eosinófilos, acompañado de abundantes neutrófilos y halos perinucleares reactivos. Es una infección de transmisión sexual: se trata también a la pareja.",
    slideTint: "#b7c4b8",
    minMag: 40,
    draw: drawTrichomonas
  },
  {
    id: "frotis-bucal",
    name: "Frotis de mucosa bucal",
    area: "citologia",
    stain: "Azul de metileno",
    careers: ["obstetricia", "medicina", "tecnologia-medica", "odontologia", "biologia", "laboratorio-clinico"],
    level: 1,
    hint: "Células grandes, planas y poligonales con un núcleo central pequeño teñido de azul.",
    explanation: "Células escamosas de la mucosa oral: grandes, poligonales, con núcleo central y bacterias de la flora bucal adheridas. Es la práctica clásica para reconocer células eucariotas y se usa en estudios de cromatina sexual y citología oral.",
    slideTint: "#9fb7e0",
    minMag: 10,
    draw: drawBucal
  },
  {
    id: "citologia-atrofica",
    name: "Citología atrófica",
    area: "citologia",
    stain: PAP,
    careers: ["obstetricia", "medicina", "tecnologia-medica", "laboratorio-clinico", "enfermeria"],
    level: 2,
    hint: "Predominan células pequeñas, redondas y cianófilas con núcleo relativamente grande.",
    explanation: "Patrón atrófico: predominio de células parabasales por falta de estrógenos (posmenopausia, lactancia), fondo granular y 'blue blobs'. No debe confundirse con HSIL: los núcleos son uniformes y de cromatina fina.",
    slideTint: "#86aeb9",
    minMag: 40,
    draw: drawAtrofica
  }
];
