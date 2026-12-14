import type { Rng } from "@/core/rng";
import type { CareerId } from "@/core/content/schema";
import type { Specimen } from "./types";
import {
  FIELD,
  C,
  TAU,
  blob,
  radial,
  granules,
  chromatin,
  nucleusFill,
  smearBackground,
  scatterRbc,
  rbc,
  crenatedRing,
  gametocyte,
  sprinklePlatelets,
  neutrophil,
  lymphocyte
} from "./primitives";

/* ============================================================ utilidades locales */

type Ctx = CanvasRenderingContext2D;
type Zone = { x: number; y: number; r: number };
type P2 = [number, number];

const rnd = (rng: Rng, a: number, b: number) => a + rng.next() * (b - a);
const far = (x: number, y: number, r: number) => Math.hypot(x - C, y - C) > r;

const LAB: CareerId[] = ["laboratorio-clinico", "tecnologia-medica"];
const careers = (...extra: CareerId[]): CareerId[] => [...LAB, ...extra];

/** Dibuja en coordenadas locales trasladadas y rotadas */
function at(ctx: Ctx, x: number, y: number, rot: number, fn: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  fn();
  ctx.restore();
}

/** Contorno cerrado que se puede "encoger" k px hacia adentro (para paredes dobles) */
type PathFn = (k: number) => void;

function ellPath(ctx: Ctx, rx: number, ry: number): PathFn {
  return (k) => {
    const a = Math.max(1, rx - k);
    const b = Math.max(1, ry - k);
    ctx.moveTo(a, 0);
    ctx.ellipse(0, 0, a, b, 0, 0, TAU);
  };
}

function polarPath(ctx: Ctx, f: (a: number) => P2, n = 90): PathFn {
  const pts = Array.from({ length: n }, (_, i) => f((i / n) * TAU));
  return (k) => {
    pts.forEach(([x, y], i) => {
      const d = Math.hypot(x, y) || 1;
      const s = Math.max(0.02, (d - k) / d);
      if (i) ctx.lineTo(x * s, y * s);
      else ctx.moveTo(x * s, y * s);
    });
    ctx.closePath();
  };
}

/** Pared refringente de doble contorno entre k0 y k0+t */
function wall(ctx: Ctx, p: PathFn, k0: number, t: number, fill: string | CanvasGradient, edge: string, lw = 1.4) {
  ctx.save();
  if (k0 === 0) {
    // halo claro de refringencia (campo claro)
    ctx.strokeStyle = "rgba(255,255,248,0.55)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    p(-3);
    ctx.stroke();
  }
  ctx.beginPath();
  p(k0);
  p(k0 + t);
  ctx.fillStyle = fill;
  ctx.fill("evenodd");
  ctx.strokeStyle = edge;
  ctx.lineWidth = lw;
  ctx.beginPath();
  p(k0);
  ctx.stroke();
  ctx.beginPath();
  p(k0 + t);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,240,0.45)";
  ctx.lineWidth = Math.max(0.8, t * 0.18);
  ctx.beginPath();
  p(k0 + t * 0.42);
  ctx.stroke();
  ctx.restore();
}

function fillIn(ctx: Ctx, p: PathFn, k: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  p(k);
  ctx.fillStyle = fill;
  ctx.fill();
}

function clipIn(ctx: Ctx, p: PathFn, k: number, fn: () => void) {
  ctx.save();
  ctx.beginPath();
  p(k);
  ctx.clip();
  fn();
  ctx.restore();
}

interface Frame {
  x: number;
  y: number;
  nx: number;
  ny: number;
  t: number;
  w: number;
}

/** Cinta de ancho variable a lo largo de una línea media; deja el path listo y devuelve los marcos */
function ribbon(ctx: Ctx, pts: P2[], w: (t: number) => number): Frame[] {
  const n = pts.length;
  const fr: Frame[] = pts.map(([x, y], i) => {
    const [x0, y0] = pts[Math.max(0, i - 1)];
    const [x1, y1] = pts[Math.min(n - 1, i + 1)];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const t = i / (n - 1);
    return { x, y, nx: -(y1 - y0) / len, ny: (x1 - x0) / len, t, w: w(t) };
  });
  ctx.beginPath();
  fr.forEach((f, i) => {
    const px = f.x + f.nx * f.w * 0.5;
    const py = f.y + f.ny * f.w * 0.5;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(fr[i].x - fr[i].nx * fr[i].w * 0.5, fr[i].y - fr[i].ny * fr[i].w * 0.5);
  ctx.closePath();
  return fr;
}

const sample = (pos: (s: number) => P2, s0: number, s1: number, n: number): P2[] =>
  Array.from({ length: n }, (_, i) => pos(s0 + ((s1 - s0) * i) / (n - 1)));

/* ============================================================ fondos */

function bubble(ctx: Ctx, x: number, y: number, r: number) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,250,0.35)";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.strokeStyle = "rgba(55,50,40,0.55)";
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(30,28,20,0.6)";
  ctx.beginPath();
  ctx.arc(x, y, r + r * 0.08, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.32, r * 0.12, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function droplet(ctx: Ctx, x: number, y: number, r: number) {
  ctx.save();
  ctx.fillStyle = radial(ctx, x, y, r, [[0, "rgba(255,253,235,0.9)"], [0.7, "rgba(250,240,200,0.75)"], [1, "rgba(200,180,120,0.7)"]]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(110,90,40,0.65)";
  ctx.stroke();
  ctx.restore();
}

function plantFiber(ctx: Ctx, x: number, y: number, rng: Rng, lugol: boolean) {
  const L = rnd(rng, 120, 320);
  const W = rnd(rng, 18, 42);
  at(ctx, x, y, rng.next() * TAU, () => {
    const top: P2[] = [];
    const bot: P2[] = [];
    for (let i = 0; i <= 10; i++) {
      const u = -L / 2 + (L * i) / 10;
      top.push([u, -W / 2 + rnd(rng, -3, 3)]);
      bot.push([u, W / 2 + rnd(rng, -3, 3)]);
    }
    ctx.beginPath();
    top.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
    ctx.closePath();
    ctx.fillStyle = lugol ? "rgba(196,146,58,0.5)" : "rgba(205,182,120,0.45)";
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = lugol ? "rgba(110,70,20,0.6)" : "rgba(110,95,55,0.6)";
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.lineWidth = 0.9;
    // vaso en espiral o paredes celulares longitudinales
    if (rng.next() > 0.5) {
      ctx.beginPath();
      for (let u = -L / 2; u < L / 2; u += 6) {
        ctx.moveTo(u, -W * 0.3);
        ctx.lineTo(u + 4, W * 0.3);
      }
      ctx.stroke();
    } else {
      for (let k = 1; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(-L / 2, -W / 2 + (W * k) / 3);
        ctx.lineTo(L / 2, -W / 2 + (W * k) / 3 + rnd(rng, -2, 2));
        ctx.stroke();
      }
      for (let u = -L / 2 + 30; u < L / 2; u += rnd(rng, 26, 50)) {
        ctx.beginPath();
        ctx.moveTo(u, -W / 2);
        ctx.lineTo(u + rnd(rng, -4, 4), W / 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
}

function plantCells(ctx: Ctx, x: number, y: number, rng: Rng, lugol: boolean) {
  const s = rnd(rng, 26, 40);
  const cols = 3 + rng.int(2);
  const rows = 2 + rng.int(2);
  const grid: P2[][] = [];
  for (let j = 0; j <= rows; j++) {
    grid.push([]);
    for (let i = 0; i <= cols; i++) grid[j].push([x + i * s + rnd(rng, -5, 5), y + j * s * 0.8 + rnd(rng, -5, 5)]);
  }
  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = lugol ? "rgba(120,80,25,0.55)" : "rgba(125,110,65,0.55)";
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
      ctx.beginPath();
      q.forEach(([a, b], k) => (k ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
      ctx.closePath();
      ctx.fillStyle = lugol ? "rgba(210,165,80,0.35)" : "rgba(215,200,150,0.35)";
      ctx.fill();
      ctx.stroke();
    }
  ctx.restore();
}

function starch(ctx: Ctx, x: number, y: number, rng: Rng, lugol: boolean) {
  const r = rnd(rng, 7, 17);
  at(ctx, x, y, rng.next() * TAU, () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.78, 0, 0, TAU);
    ctx.fillStyle = lugol ? "rgba(62,40,88,0.7)" : "rgba(252,250,238,0.7)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = lugol ? "rgba(35,20,55,0.8)" : "rgba(100,95,80,0.6)";
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, 0, r * 0.5, r * 0.35, 0, 0, TAU);
    ctx.strokeStyle = lugol ? "rgba(120,100,150,0.5)" : "rgba(140,135,115,0.4)";
    ctx.stroke();
  });
}

/** Heces en examen directo: suero fisiológico (beige) o lugol (amarillo-pardo) */
function stoolBackground(ctx: Ctx, rng: Rng, lugol = false, keep = 220) {
  ctx.fillStyle = lugol ? "#e2c88a" : "#e7dec4";
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 42; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = 140 + rng.next() * 300;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, lugol ? "rgba(170,115,35,0.13)" : "rgba(150,128,85,0.11)");
    g.addColorStop(1, "rgba(150,128,85,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = lugol ? `rgba(105,65,18,${0.05 + rng.next() * 0.12})` : `rgba(95,82,52,${0.05 + rng.next() * 0.12})`;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.5 + rng.next() * 2.2, 0, TAU);
    ctx.fill();
  }
  // detrito amorfo
  for (let i = 0; i < 70; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (!far(x, y, keep + 30)) continue;
    blob(ctx, x, y, rnd(rng, 6, 24), rng, 0.4, 9);
    ctx.fillStyle = lugol ? `rgba(140,90,30,${0.2 + rng.next() * 0.25})` : `rgba(130,112,72,${0.2 + rng.next() * 0.25})`;
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(70,55,30,0.35)";
    ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (far(x, y, keep + 200)) plantFiber(ctx, x, y, rng, lugol);
  }
  for (let i = 0; i < 4; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (far(x, y, keep + 220)) plantCells(ctx, x, y, rng, lugol);
  }
  for (let i = 0; i < 30; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (far(x, y, keep + 20)) starch(ctx, x, y, rng, lugol);
  }
  for (let i = 0; i < 16; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (far(x, y, keep + 20)) droplet(ctx, x, y, rnd(rng, 4, 14));
  }
  for (let i = 0; i < 4; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = rnd(rng, 30, 80);
    if (far(x, y, keep + r + 40)) bubble(ctx, x, y, r);
  }
  if (lugol) {
    // pequeñas levaduras / cuerpos teñidos de pardo
    for (let i = 0; i < 18; i++) {
      const x = rng.next() * FIELD;
      const y = rng.next() * FIELD;
      if (!far(x, y, keep + 30)) continue;
      const r = rnd(rng, 7, 12);
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.8, rng.next() * TAU, 0, TAU);
      ctx.fillStyle = "rgba(150,95,30,0.6)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(80,45,10,0.7)";
      ctx.stroke();
    }
  }
}

/** Eritrocito sin teñir en heces / examen en fresco */
function wetRbc(ctx: Ctx, x: number, y: number, r: number, tone = "rgba(220,175,120,0.6)") {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = radial(ctx, x, y, r, [[0, "rgba(240,215,175,0.55)"], [0.6, tone], [1, tone]]);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(140,95,55,0.6)";
  ctx.stroke();
  ctx.restore();
}

/** Cinta adhesiva transparente (test de Graham) */
function tapeBackground(ctx: Ctx, rng: Rng, keep = 260) {
  ctx.fillStyle = "#eceee8";
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 30; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = 150 + rng.next() * 260;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(200,205,190,0.12)");
    g.addColorStop(1, "rgba(200,205,190,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // estrías del adhesivo
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 120; i++) {
    const y = rng.next() * FIELD;
    ctx.strokeStyle = `rgba(150,155,140,${0.05 + rng.next() * 0.08})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(FIELD, y + rnd(rng, -20, 20));
    ctx.stroke();
  }
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = `rgba(100,105,90,${0.04 + rng.next() * 0.08})`;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.5 + rng.next() * 2, 0, TAU);
    ctx.fill();
  }
  // escamas cutáneas anucleadas
  for (let i = 0; i < 6; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (!far(x, y, keep + 80)) continue;
    blob(ctx, x, y, rnd(rng, 60, 110), rng, 0.28, 7);
    ctx.fillStyle = "rgba(220,222,205,0.45)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(120,125,105,0.4)";
    ctx.stroke();
  }
  // fibras textiles
  for (let i = 0; i < 3; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (!far(x, y, keep + 300)) continue;
    const a = rng.next() * TAU;
    ctx.strokeStyle = "rgba(90,100,120,0.45)";
    ctx.lineWidth = rnd(rng, 4, 8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * 200 + rnd(rng, -80, 80), y + Math.sin(a) * 200, x + Math.cos(a) * 420, y + Math.sin(a) * 420);
    ctx.stroke();
  }
  // burbujas aplanadas
  for (let i = 0; i < 6; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = rnd(rng, 25, 90);
    if (far(x, y, keep + r + 40)) bubble(ctx, x, y, r);
  }
}

/** Fondo de tinción tricrómica (verde-azulado) */
function trichromeBackground(ctx: Ctx, rng: Rng, keep = 200) {
  ctx.fillStyle = "#e1e9e3";
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 40; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = 120 + rng.next() * 280;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng.next() > 0.7 ? "rgba(170,110,150,0.10)" : "rgba(80,140,125,0.12)");
    g.addColorStop(1, "rgba(80,140,125,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rng.next() > 0.8 ? `rgba(150,60,120,${0.1 + rng.next() * 0.2})` : `rgba(50,110,100,${0.08 + rng.next() * 0.18})`;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.5 + rng.next() * 2.4, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 80; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (!far(x, y, keep)) continue;
    blob(ctx, x, y, rnd(rng, 6, 26), rng, 0.4, 9);
    ctx.fillStyle = rng.next() > 0.75 ? "rgba(160,80,130,0.35)" : "rgba(70,130,115,0.32)";
    ctx.fill();
  }
  // bacterias
  ctx.lineCap = "round";
  ctx.lineWidth = 2;
  for (let i = 0; i < 500; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const a = rng.next() * TAU;
    ctx.strokeStyle = "rgba(60,100,110,0.5)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
    ctx.stroke();
  }
}

/** Fondo de Ziehl-Neelsen modificado (contracolor azul de metileno) */
function znBackground(ctx: Ctx, rng: Rng) {
  ctx.fillStyle = "#e3ecf5";
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 44; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = 120 + rng.next() * 300;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(70,110,180,0.13)");
    g.addColorStop(1, "rgba(70,110,180,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(40,75,150,${0.06 + rng.next() * 0.16})`;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.5 + rng.next() * 2.2, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 90; i++) {
    blob(ctx, rng.next() * FIELD, rng.next() * FIELD, rnd(rng, 6, 30), rng, 0.4, 9);
    ctx.fillStyle = `rgba(60,95,170,${0.15 + rng.next() * 0.22})`;
    ctx.fill();
  }
  // bacterias y levaduras azules
  ctx.lineCap = "round";
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 900; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const a = rng.next() * TAU;
    const l = rnd(rng, 3, 7);
    ctx.strokeStyle = "rgba(35,70,155,0.6)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (!far(x, y, 60)) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, rnd(rng, 10, 14), rnd(rng, 7, 9), rng.next() * TAU, 0, TAU);
    ctx.fillStyle = "rgba(55,90,175,0.65)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(25,45,110,0.7)";
    ctx.stroke();
  }
}

/* ============================================================ hemoparásitos */

function schuffner(ctx: Ctx, x: number, y: number, r: number, rng: Rng, n = 46) {
  ctx.save();
  ctx.globalAlpha = 0.85;
  granules(ctx, x, y, r, n, 1.05, "#c4506e", rng);
  ctx.restore();
}

/** Eritrocito agrandado y pálido (parasitado por P. vivax) */
function vivaxRbc(ctx: Ctx, x: number, y: number, rng: Rng, r = 24) {
  rbc(ctx, x, y, rng, { r, pallor: 0, tone: "#ebb6b6" });
  schuffner(ctx, x, y, r * 0.84, rng);
}

function amoeboid(ctx: Ctx, x: number, y: number, rng: Rng, s = 1) {
  const pts: P2[] = [];
  const a0 = rng.next() * TAU;
  for (let i = 0; i < 7; i++) {
    const a = a0 + i * 0.95 + rnd(rng, -0.3, 0.3);
    const d = rnd(rng, 3, 11) * s;
    pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
  }
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(78,100,186,0.9)";
  ctx.lineWidth = 3.2 * s;
  ctx.beginPath();
  pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  ctx.stroke();
  blob(ctx, pts[0][0], pts[0][1], 4.6 * s, rng, 0.3, 8);
  ctx.fillStyle = "rgba(78,100,186,0.85)";
  ctx.fill();
  ctx.fillStyle = "rgba(240,215,222,0.85)";
  ctx.beginPath();
  ctx.arc(pts[0][0] + 0.8, pts[0][1] + 0.8, 1.8 * s, 0, TAU);
  ctx.fill();
  granules(ctx, x, y, 8 * s, 5, 0.8, "rgba(115,72,25,0.9)", rng);
  ctx.fillStyle = "#8c1745";
  ctx.beginPath();
  ctx.arc(pts[3][0], pts[3][1], 2.4 * s, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function vivaxRing(ctx: Ctx, x: number, y: number, rng: Rng) {
  const a = rng.next() * TAU;
  const rx = x + Math.cos(a) * 4;
  const ry = y + Math.sin(a) * 4;
  ctx.strokeStyle = "rgba(75,95,180,0.95)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(rx, ry, 7, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = "#861541";
  ctx.beginPath();
  ctx.arc(rx + Math.cos(a) * 7, ry + Math.sin(a) * 7, 2.6, 0, TAU);
  ctx.fill();
}

function vivaxGametocyte(ctx: Ctx, x: number, y: number, rng: Rng) {
  blob(ctx, x, y, 20, rng, 0.06, 14);
  ctx.fillStyle = radial(ctx, x, y, 20, [[0, "#8796cf"], [0.8, "#6878bd"], [1, "#5a69ad"]]);
  ctx.fill();
  blob(ctx, x + 5, y - 4, 7, rng, 0.25, 9);
  ctx.fillStyle = "rgba(160,40,90,0.75)";
  ctx.fill();
  granules(ctx, x, y, 17, 26, 0.9, "rgba(110,68,22,0.9)", rng);
}

function merozoite(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = "rgba(92,108,192,0.75)";
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#86143f";
  ctx.beginPath();
  ctx.arc(x + 0.6, y - 0.4, 2.1, 0, TAU);
  ctx.fill();
}

function schizont(ctx: Ctx, x: number, y: number, rng: Rng, n = 16) {
  rbc(ctx, x, y, rng, { r: 27, pallor: 0, tone: "#e8b2b3" });
  schuffner(ctx, x, y, 23, rng, 54);
  blob(ctx, x, y, 18, rng, 0.12, 12);
  ctx.fillStyle = "rgba(120,135,200,0.32)";
  ctx.fill();
  const inner = Math.min(5, Math.floor(n / 4));
  const outer = n - inner;
  const a0 = rng.next() * TAU;
  for (let i = 0; i < outer; i++) {
    const a = a0 + (i / outer) * TAU + rnd(rng, -0.05, 0.05);
    merozoite(ctx, x + Math.cos(a) * 14, y + Math.sin(a) * 14);
  }
  for (let i = 0; i < inner; i++) {
    const a = a0 + (i / inner) * TAU + 0.3;
    merozoite(ctx, x + Math.cos(a) * 7.5, y + Math.sin(a) * 7.5);
  }
  blob(ctx, x, y, 4.2, rng, 0.35, 8);
  ctx.fillStyle = "#4a2d10";
  ctx.fill();
  granules(ctx, x, y, 5, 8, 0.9, "rgba(70,40,10,0.9)", rng);
}

function piriform(ctx: Ctx, x: number, y: number, ang: number, len = 8) {
  at(ctx, x, y, ang, () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.4, -len * 0.5, len * 1.15, -len * 0.48, len * 1.1, 0);
    ctx.bezierCurveTo(len * 1.15, len * 0.48, len * 0.4, len * 0.5, 0, 0);
    ctx.closePath();
    ctx.fillStyle = "rgba(150,165,225,0.45)";
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(70,95,180,0.95)";
    ctx.stroke();
    ctx.fillStyle = "#86143f";
    ctx.beginPath();
    ctx.arc(len * 0.82, 0, 1.7, 0, TAU);
    ctx.fill();
  });
}

function babesiaRing(ctx: Ctx, x: number, y: number, rng: Rng) {
  const r = rnd(rng, 2.8, 4.8);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = "rgba(70,95,180,0.95)";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  const a = rng.next() * TAU;
  ctx.fillStyle = "#86143f";
  ctx.beginPath();
  ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.6, 0, TAU);
  ctx.fill();
}

function tetrad(ctx: Ctx, x: number, y: number, rng: Rng) {
  const a0 = rng.next() * TAU;
  for (let k = 0; k < 4; k++) piriform(ctx, x, y, a0 + (k * Math.PI) / 2, 6.5);
}

/** Tripomastigote en "C": cinetoplasto grande subterminal */
function trypo(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  at(ctx, x, y, rot, () => {
    const R = 32;
    const th0 = Math.PI * 0.12;
    const span = Math.PI * 1.32;
    const N = 48;
    const pt = (t: number): [number, number, number] => {
      const th = th0 + t * span;
      return [R * Math.cos(th), R * Math.sin(th), th];
    };
    const w = (t: number) => 2.5 + 8.5 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.04)), 0.7);
    // membrana ondulante (lado convexo) y flagelo
    const mem: P2[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const [px, py, th] = pt(t);
      const off = t < 0.25 ? w(t) / 2 : w(t) / 2 + 2 + 2.6 * Math.abs(Math.sin(t * 16));
      mem.push([px + Math.cos(th) * off, py + Math.sin(th) * off]);
    }
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const [px, py] = pt(i / N);
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    for (let i = N; i >= 0; i--) ctx.lineTo(mem[i][0], mem[i][1]);
    ctx.closePath();
    ctx.fillStyle = "rgba(175,155,220,0.45)";
    ctx.fill();
    ctx.strokeStyle = "rgba(95,65,165,0.85)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    mem.forEach(([a, b], i) => (i > N * 0.25 ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    // flagelo libre que continúa la curva
    for (let i = 1; i <= 14; i++) {
      const th = th0 + span + (i / 14) * 0.75;
      const rr = R + w(1) / 2 + 2 + i * 0.9;
      ctx.lineTo(rr * Math.cos(th), rr * Math.sin(th));
    }
    ctx.stroke();
    // cuerpo
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const [px, py, th] = pt(t);
      const h = w(t) / 2;
      if (i) ctx.lineTo(px + Math.cos(th) * h, py + Math.sin(th) * h);
      else ctx.moveTo(px + Math.cos(th) * h, py + Math.sin(th) * h);
    }
    for (let i = N; i >= 0; i--) {
      const t = i / N;
      const [px, py, th] = pt(t);
      const h = w(t) / 2;
      ctx.lineTo(px - Math.cos(th) * h, py - Math.sin(th) * h);
    }
    ctx.closePath();
    ctx.fillStyle = "#a28bd0";
    ctx.fill();
    ctx.strokeStyle = "rgba(80,50,140,0.55)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.3;
    granules(ctx, 0, 0, R + 8, 60, 1, "#5a3a9a", rng);
    ctx.restore();
    // núcleo central
    const [nx, ny, nth] = pt(0.5);
    ctx.beginPath();
    ctx.ellipse(nx, ny, 7.5, 4.3, nth + Math.PI / 2, 0, TAU);
    ctx.fillStyle = "#56258f";
    ctx.fill();
    // cinetoplasto grande, que abomba el extremo posterior
    const [kx, ky] = pt(0.07);
    ctx.fillStyle = "rgba(210,190,235,0.7)";
    ctx.beginPath();
    ctx.arc(kx, ky, 6.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#3b0b35";
    ctx.beginPath();
    ctx.arc(kx, ky, 4.4, 0, TAU);
    ctx.fill();
  });
}

function amastigote(ctx: Ctx, x: number, y: number, rng: Rng) {
  at(ctx, x, y, rng.next() * TAU, () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5, 4.8, 0, 0, TAU);
    ctx.fillStyle = "rgba(160,168,220,0.9)";
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(80,70,150,0.6)";
    ctx.stroke();
    ctx.fillStyle = "#7a1d5a";
    ctx.beginPath();
    ctx.ellipse(-2.3, 0, 2.8, 2.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#3a0b3a";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(3.5, -1.9);
    ctx.lineTo(3.9, 1.9);
    ctx.stroke();
  });
}

/* ============================================================ huevos de helmintos */

function hooks(ctx: Ctx, x: number, y: number, rng: Rng, s = 1) {
  const a0 = rng.next() * TAU;
  ctx.save();
  ctx.lineCap = "round";
  for (let k = 0; k < 6; k++) {
    const a = a0 + (k - 2.5) * 0.32;
    const x0 = x + Math.cos(a + Math.PI) * 4 * s;
    const y0 = y + Math.sin(a + Math.PI) * 4 * s;
    const x1 = x0 + Math.cos(a) * 12 * s;
    const y1 = y0 + Math.sin(a) * 12 * s;
    for (const [lw, col] of [[2.8, "rgba(80,60,25,0.7)"], [1.3, "rgba(255,250,225,0.95)"]] as const) {
      ctx.lineWidth = lw * s;
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + Math.cos(a + 0.4) * 7 * s, y0 + Math.sin(a + 0.4) * 7 * s, x1, y1);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function ascarisFertile(ctx: Ctx, x: number, y: number, rot: number, rng: Rng, s = 1) {
  const rx = 138 * s;
  const ry = 106 * s;
  at(ctx, x, y, rot, () => {
    const p = ellPath(ctx, rx, ry);
    ctx.strokeStyle = "rgba(255,255,245,0.5)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    p(-12 * s);
    ctx.stroke();
    // capa albuminosa mamelonada
    const n = Math.round(80 * s);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(rng, -0.03, 0.03);
      const r = rnd(rng, 7, 12) * s;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (rx - 4 * s), Math.sin(a) * (ry - 4 * s), r, 0, TAU);
      ctx.fillStyle = "#8a5a21";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(65,38,10,0.65)";
      ctx.stroke();
    }
    fillIn(ctx, p, 2 * s, radial(ctx, 0, 0, rx, [[0, "#a97834"], [0.8, "#946124"], [1, "#7c4e18"]]));
    ctx.save();
    ctx.beginPath();
    p(-12 * s);
    p(22 * s);
    ctx.clip("evenodd");
    for (let i = 0; i < 160 * s; i++) {
      const a = rng.next() * TAU;
      const k = rnd(rng, 0.84, 1.02);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rx * k, Math.sin(a) * ry * k, rnd(rng, 4, 8) * s, 0, TAU);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(60,35,8,0.35)";
      ctx.stroke();
    }
    granules(ctx, 0, 0, rx + 10, 260, 1.6 * s, "rgba(225,180,105,0.3)", rng);
    ctx.restore();
    // cubierta gruesa lisa y transparente
    wall(ctx, p, 22 * s, 13 * s, "#d8b86c", "rgba(90,60,20,0.85)", 1.3);
    fillIn(ctx, p, 35 * s, "rgba(238,220,165,0.92)");
    // cigoto sin segmentar
    blob(ctx, 0, 0, 60 * s, rng, 0.05, 16);
    ctx.fillStyle = radial(ctx, 0, 0, 60 * s, [[0, "#bd924d"], [0.75, "#a37a3a"], [1, "#8a6328"]]);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(85,55,15,0.6)";
    ctx.stroke();
    ctx.save();
    ctx.clip();
    granules(ctx, 0, 0, 58 * s, 320, 1.5 * s, "rgba(80,50,15,0.4)", rng);
    granules(ctx, 0, 0, 58 * s, 120, 1.6 * s, "rgba(245,215,150,0.4)", rng);
    ctx.restore();
  });
}

function ascarisInfertile(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  const rx = 192;
  const ry = 92;
  const f1 = rng.next() * TAU;
  const f2 = rng.next() * TAU;
  const f = (a: number): P2 => [rx * Math.cos(a) * (1 + 0.05 * Math.sin(3 * a + f1)), ry * Math.sin(a) * (1 + 0.07 * Math.cos(2 * a + f2))];
  at(ctx, x, y, rot, () => {
    const p = polarPath(ctx, f, 110);
    ctx.strokeStyle = "rgba(255,255,245,0.5)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    p(-8);
    ctx.stroke();
    // mamelones escasos e irregulares
    for (let i = 0; i < 70; i++) {
      if (rng.next() < 0.3) continue;
      const a = (i / 70) * TAU;
      const [px, py] = f(a);
      ctx.beginPath();
      ctx.arc(px * 0.985, py * 0.985, rnd(rng, 3.5, 8), 0, TAU);
      ctx.fillStyle = "#8f5f24";
      ctx.fill();
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = "rgba(65,38,10,0.6)";
      ctx.stroke();
    }
    fillIn(ctx, p, 1, "#94632a");
    wall(ctx, p, 9, 6, "#c79e58", "rgba(85,55,18,0.85)", 1.1);
    fillIn(ctx, p, 15, "#c69a52");
    // gránulos refringentes desorganizados
    clipIn(ctx, p, 15, () => {
      for (let i = 0; i < 110; i++) {
        const a = rng.next() * TAU;
        const d = Math.sqrt(rng.next()) * 0.95;
        const gx = Math.cos(a) * rx * d;
        const gy = Math.sin(a) * ry * d;
        const r = rnd(rng, 4, 15);
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, TAU);
        ctx.fillStyle = "rgba(238,210,145,0.75)";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(100,65,20,0.6)";
        ctx.stroke();
        ctx.fillStyle = "rgba(255,250,230,0.8)";
        ctx.beginPath();
        ctx.arc(gx - r * 0.3, gy - r * 0.3, r * 0.22, 0, TAU);
        ctx.fill();
      }
    });
  });
}

function trichurisEgg(ctx: Ctx, x: number, y: number, rot: number, rng: Rng, s = 1) {
  const rx = 112 * s;
  const ry = 48 * s;
  const f = (a: number): P2 => [rx * Math.cos(a), ry * Math.sin(a) * (0.8 + 0.2 * Math.abs(Math.sin(a)))];
  at(ctx, x, y, rot, () => {
    const p = polarPath(ctx, f, 90);
    wall(ctx, p, 0, 11 * s, radial(ctx, 0, 0, rx, [[0, "#a46c26"], [1, "#82511a"]]), "rgba(70,40,10,0.9)", 1.4);
    fillIn(ctx, p, 11 * s, radial(ctx, 0, 0, rx, [[0, "#d3a75c"], [1, "#bb8c42"]]));
    clipIn(ctx, p, 11 * s, () => {
      granules(ctx, 0, 0, rx, 380, 1.5 * s, "rgba(110,72,25,0.45)", rng);
      granules(ctx, 0, 0, rx, 120, 1.5 * s, "rgba(250,225,160,0.4)", rng);
    });
    // tapones polares hialinos
    for (const sg of [-1, 1]) {
      const px = sg * (rx + 2 * s);
      ctx.beginPath();
      ctx.ellipse(px, 0, 12 * s, 15 * s, 0, 0, TAU);
      ctx.fillStyle = radial(ctx, px, 0, 15 * s, [[0, "rgba(252,248,228,0.97)"], [1, "rgba(228,215,170,0.95)"]]);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(110,80,30,0.85)";
      ctx.stroke();
    }
  });
}

function hookwormEgg(ctx: Ctx, x: number, y: number, rot: number, rng: Rng, cells = 8) {
  const rx = 148;
  const ry = 82;
  at(ctx, x, y, rot, () => {
    const p = ellPath(ctx, rx, ry);
    fillIn(ctx, p, 0, "rgba(248,246,236,0.7)");
    wall(ctx, p, 0, 3, "rgba(250,250,240,0.7)", "rgba(75,75,65,0.85)", 1.1);
    const pos: P2[] =
      cells === 4
        ? [[-34, -20], [30, -22], [-30, 22], [34, 20]]
        : [[-66, -20], [-22, -27], [22, -25], [66, -18], [-64, 22], [-20, 27], [24, 25], [66, 19]];
    const r = cells === 4 ? 42 : 29;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx - 34, ry - 18, 0, 0, TAU);
    ctx.clip();
    pos.forEach(([bx, by]) => {
      const cx = bx + rnd(rng, -4, 4);
      const cy = by + rnd(rng, -3, 3);
      blob(ctx, cx, cy, r, rng, 0.08, 12);
      ctx.fillStyle = radial(ctx, cx, cy, r, [[0, "#c9b58c"], [0.75, "#a8936a"], [1, "#8a7650"]]);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(75,62,38,0.7)";
      ctx.stroke();
      ctx.save();
      ctx.clip();
      granules(ctx, cx, cy, r, 80, 1.3, "rgba(80,65,35,0.4)", rng);
      granules(ctx, cx, cy, r, 25, 1.4, "rgba(250,240,210,0.45)", rng);
      ctx.restore();
    });
    ctx.restore();
  });
}

function enterobiusEgg(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  const rx = 122;
  const ry = 58;
  const f = (a: number): P2 => [rx * Math.cos(a), ry * Math.sin(a) * (Math.sin(a) > 0 ? 0.6 : 1)];
  at(ctx, x, y, rot, () => {
    const p = polarPath(ctx, f, 100);
    wall(ctx, p, 0, 7, "rgba(236,240,230,0.88)", "rgba(65,75,65,0.85)", 1.3);
    fillIn(ctx, p, 7, "rgba(226,229,212,0.75)");
    // larva enrollada en el interior
    const pts: P2[] = [];
    for (let i = 0; i <= 50; i++) {
      const a = 0.5 + (i / 50) * (TAU - 1.1);
      const [px, py] = f(a);
      pts.push([px * 0.6, py * 0.5 - 4]);
    }
    clipIn(ctx, p, 9, () => {
      ribbon(ctx, pts, (t) => 4 + 18 * Math.pow(Math.sin(Math.PI * t), 0.5));
      ctx.fillStyle = "rgba(178,182,150,0.8)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(85,90,65,0.7)";
      ctx.stroke();
      granules(ctx, 0, -4, rx * 0.7, 200, 1.1, "rgba(90,95,70,0.35)", rng);
    });
  });
}

function taeniaEgg(ctx: Ctx, x: number, y: number, rng: Rng, s = 1) {
  const R = 72 * s;
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,245,0.5)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x, y, R + 3, 0, TAU);
  ctx.stroke();
  // embrióforo grueso, pardo, con estriaciones radiales
  ctx.beginPath();
  ctx.arc(x, y, R, 0, TAU);
  ctx.arc(x, y, R - 17 * s, 0, TAU, true);
  ctx.fillStyle = radial(ctx, x, y, R, [[0, "#8a5a22"], [0.8, "#7b4c1a"], [1, "#6a3f12"]]);
  ctx.fill();
  ctx.lineWidth = 1.1;
  const n = Math.round(150 * s);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    ctx.strokeStyle = i % 2 ? "rgba(50,28,6,0.6)" : "rgba(225,185,115,0.38)";
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (R - 16 * s), y + Math.sin(a) * (R - 16 * s));
    ctx.lineTo(x + Math.cos(a) * (R - 1), y + Math.sin(a) * (R - 1));
    ctx.stroke();
  }
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(50,28,6,0.85)";
  ctx.beginPath();
  ctx.arc(x, y, R, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, R - 17 * s, 0, TAU);
  ctx.stroke();
  // oncosfera
  ctx.beginPath();
  ctx.arc(x, y, R - 18 * s, 0, TAU);
  ctx.fillStyle = radial(ctx, x, y, R - 18 * s, [[0, "#ddc48a"], [1, "#c6a768"]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  granules(ctx, x, y, R - 18 * s, 160, 1.3 * s, "rgba(110,80,30,0.4)", rng);
  ctx.restore();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "rgba(110,80,30,0.5)";
  ctx.beginPath();
  ctx.arc(x, y, R - 26 * s, 0, TAU);
  ctx.stroke();
  hooks(ctx, x, y, rng, s);
  ctx.restore();
}

function hymenolepisEgg(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  at(ctx, x, y, rot, () => {
    const outer = ellPath(ctx, 92, 80);
    fillIn(ctx, outer, 0, "rgba(242,238,215,0.75)");
    wall(ctx, outer, 0, 2.5, "rgba(245,245,235,0.6)", "rgba(85,85,70,0.85)", 1.1);
    clipIn(ctx, outer, 3, () => granules(ctx, 0, 0, 90, 70, 1.1, "rgba(120,115,85,0.3)", rng));
    // filamentos polares desde los mamelones
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(105,100,75,0.65)";
    for (const sg of [-1, 1]) {
      const n = 5 + rng.int(3);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const ex = sg * rnd(rng, -45, 55);
        const ey = side * rnd(rng, 50, 70);
        ctx.beginPath();
        ctx.moveTo(sg * 58, 0);
        ctx.bezierCurveTo(sg * rnd(rng, 70, 84), side * rnd(rng, 10, 30), sg * rnd(rng, 60, 85), ey * 0.8, ex, ey);
        ctx.stroke();
      }
    }
    // embrióforo con engrosamientos polares
    const inner = ellPath(ctx, 52, 42);
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sg * 53, 0, 7, 6, 0, 0, TAU);
      ctx.fillStyle = "rgba(205,195,150,0.95)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(90,85,60,0.8)";
      ctx.stroke();
    }
    wall(ctx, inner, 0, 3, "rgba(215,205,165,0.9)", "rgba(85,80,55,0.85)", 1.1);
    fillIn(ctx, inner, 3, radial(ctx, 0, 0, 50, [[0, "#e2d6ad"], [1, "#cdbf8f"]]));
    clipIn(ctx, inner, 3, () => granules(ctx, 0, 0, 50, 120, 1.1, "rgba(110,100,60,0.4)", rng));
    hooks(ctx, 0, 0, rng, 0.85);
  });
}

function fasciolaEgg(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  const rx = 318;
  const ry = 176;
  const f = (a: number): P2 => [rx * Math.cos(a), ry * Math.sin(a) * (1 - 0.07 * Math.cos(a))];
  at(ctx, x, y, rot, () => {
    const p = polarPath(ctx, f, 120);
    wall(ctx, p, 0, 5, "#b6842d", "rgba(85,55,12,0.9)", 1.4);
    fillIn(ctx, p, 5, radial(ctx, 0, 0, rx, [[0, "#dcb466"], [1, "#c99c48"]]));
    const pal = ["#c99b45", "#cfa452", "#c2933e", "#d4ab5a", "#bf8f3a"];
    clipIn(ctx, p, 6, () => {
      for (let gy = -ry; gy <= ry; gy += 34)
        for (let gx = -rx; gx <= rx; gx += 38) {
          const cx = gx + rnd(rng, -7, 7) + ((gy / 34) % 2 ? 19 : 0);
          const cy = gy + rnd(rng, -6, 6);
          const r = rnd(rng, 19, 24);
          blob(ctx, cx, cy, r, rng, 0.14, 9);
          ctx.fillStyle = rng.pick(pal);
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "rgba(120,80,25,0.45)";
          ctx.stroke();
          granules(ctx, cx, cy, r * 0.8, 14, 1.4, "rgba(110,70,20,0.45)", rng);
          ctx.fillStyle = "rgba(255,240,200,0.5)";
          ctx.beginPath();
          ctx.arc(cx + rnd(rng, -6, 6), cy + rnd(rng, -6, 6), 2.4, 0, TAU);
          ctx.fill();
        }
      // célula germinal cerca del opérculo
      ctx.beginPath();
      ctx.arc(rx * 0.62, 0, 30, 0, TAU);
      ctx.fillStyle = "rgba(240,225,185,0.9)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(110,75,25,0.6)";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx * 0.62 + 4, -3, 10, 0, TAU);
      ctx.fillStyle = "rgba(170,130,70,0.7)";
      ctx.fill();
    });
    // opérculo
    const [ox, oy] = f(0.43);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = "rgba(80,50,10,0.9)";
    ctx.beginPath();
    ctx.moveTo(ox, -oy);
    ctx.quadraticCurveTo(ox - 28, 0, ox, oy);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(ox - 2, sg * oy);
      ctx.lineTo(ox + 5, sg * (oy + 6));
      ctx.stroke();
    }
    // engrosamiento abopercular
    ctx.beginPath();
    ctx.ellipse(-rx + 3, 0, 6, 11, 0, 0, TAU);
    ctx.fillStyle = "#8f6220";
    ctx.fill();
  });
}

/* ============================================================ protozoos intestinales */

function giardiaTroph(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  const L = 66;
  const h = 20;
  at(ctx, x, y, rot, () => {
    // flagelos
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(85,45,85,0.5)";
    const fl = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
    };
    fl(L * 0.48, 0.8, L * 0.7, rnd(rng, -8, 8), L * 0.95, rnd(rng, -6, 6));
    fl(L * 0.48, -0.8, L * 0.7, rnd(rng, -8, 8), L * 0.92, rnd(rng, -10, 10));
    for (const sg of [-1, 1]) {
      fl(L * 0.15, sg * h * 0.6, L * 0.35, sg * h * 1.3, L * 0.6, sg * h * 1.2);
      fl(L * 0.3, sg * h * 0.35, L * 0.5, sg * h * 0.9, L * 0.75, sg * h * 0.8);
      fl(-L * 0.3, sg * h * 0.5, -L * 0.25, sg * h * 1.4, L * 0.05, sg * h * 1.6);
    }
    ctx.beginPath();
    ctx.moveTo(-L * 0.5, 0);
    ctx.bezierCurveTo(-L * 0.5, -h * 1.12, -L * 0.05, -h * 1.05, L * 0.2, -h * 0.55);
    ctx.quadraticCurveTo(L * 0.42, -h * 0.18, L * 0.5, 0);
    ctx.quadraticCurveTo(L * 0.42, h * 0.18, L * 0.2, h * 0.55);
    ctx.bezierCurveTo(-L * 0.05, h * 1.05, -L * 0.5, h * 1.12, -L * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = radial(ctx, -L * 0.1, 0, L * 0.55, [[0, "#a9c6c0"], [0.8, "#7ea7a2"], [1, "#6a9590"]]);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(40,80,80,0.7)";
    ctx.stroke();
    ctx.save();
    ctx.clip();
    granules(ctx, 0, 0, L * 0.5, 90, 0.9, "rgba(40,90,90,0.35)", rng);
    ctx.restore();
    // disco suctorio
    ctx.beginPath();
    ctx.ellipse(-L * 0.14, 0, L * 0.3, h * 0.86, 0, 0, TAU);
    ctx.fillStyle = "rgba(225,240,235,0.32)";
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(55,95,95,0.4)";
    ctx.stroke();
    // axonemas
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(100,30,85,0.6)";
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.3, sg * 1.5);
      ctx.lineTo(L * 0.5, sg * 0.7);
      ctx.stroke();
    }
    // dos núcleos ("ojos") con cariosoma central
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-L * 0.18, sg * h * 0.4, 6, 5, 0, 0, TAU);
      ctx.fillStyle = "rgba(232,205,220,0.65)";
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "#7a2058";
      ctx.stroke();
      ctx.fillStyle = "#6a1048";
      ctx.beginPath();
      ctx.arc(-L * 0.18, sg * h * 0.4, 2.3, 0, TAU);
      ctx.fill();
    }
    // cuerpos medianos ("boca")
    ctx.lineWidth = 2.3;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#6a1a50";
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.06, sg * 1.5);
      ctx.quadraticCurveTo(L * 0.1, sg * 5, L * 0.05, sg * 7.5);
      ctx.stroke();
    }
  });
}

function giardiaCyst(ctx: Ctx, x: number, y: number, rot: number, rng: Rng) {
  at(ctx, x, y, rot, () => {
    const p = ellPath(ctx, 27, 19);
    fillIn(ctx, p, 0, "rgba(250,238,200,0.92)");
    wall(ctx, p, 0, 2, "rgba(250,240,205,0.85)", "rgba(90,58,18,0.9)", 1);
    // citoplasma retraído de la pared
    ctx.beginPath();
    ctx.ellipse(1.5, 0.5, 21.5, 14, 0, 0, TAU);
    ctx.fillStyle = radial(ctx, 0, 0, 22, [[0, "#cc9842"], [1, "#a8722a"]]);
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(100,60,15,0.6)";
    ctx.stroke();
    ctx.save();
    ctx.clip();
    granules(ctx, 0, 0, 21, 40, 0.8, "rgba(90,55,15,0.45)", rng);
    ctx.restore();
    // axonemas
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(85,50,12,0.75)";
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-15, sg * 1.4);
      ctx.quadraticCurveTo(2, sg * 2.5, 18, sg * 0.8);
      ctx.stroke();
    }
    // cuerpos medianos
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(6, sg * 3);
      ctx.quadraticCurveTo(9, sg * 6, 7, sg * 8.5);
      ctx.stroke();
    }
    // 4 núcleos en un polo
    const nuc: P2[] = [[-12, -5.5], [-12, 5.5], [-5, -8], [-5, 8]];
    nuc.forEach(([nx, ny]) => {
      ctx.beginPath();
      ctx.arc(nx, ny, 3, 0, TAU);
      ctx.fillStyle = "rgba(235,200,130,0.7)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#5a3410";
      ctx.stroke();
      ctx.fillStyle = "#4a2a08";
      ctx.beginPath();
      ctx.arc(nx, ny, 1.1, 0, TAU);
      ctx.fill();
    });
  });
}

function amoebaNucleus(ctx: Ctx, x: number, y: number, r: number, rng: Rng, col: string, eccentric: boolean) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = "rgba(240,215,160,0.45)";
  ctx.fill();
  // cromatina periférica en grumos (irregular en E. coli)
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const w = eccentric ? rnd(rng, 0.6, 2.2) : 1.1;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, w, 0, TAU);
    ctx.fill();
  }
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = col;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  const ka = rng.next() * TAU;
  const kd = eccentric ? r * 0.45 : 0;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(x + Math.cos(ka) * kd, y + Math.sin(ka) * kd, eccentric ? 2.4 : 2.2, 0, TAU);
  ctx.fill();
}

function coliCyst(ctx: Ctx, x: number, y: number, rng: Rng, s = 1) {
  const R = 86 * s;
  at(ctx, x, y, rng.next() * TAU, () => {
    const off = Array.from({ length: 6 }, () => rng.next() * TAU);
    const f = (a: number): P2 => {
      const k = 1 + 0.025 * Math.sin(2 * a + off[0]) + 0.015 * Math.sin(3 * a + off[1]);
      return [R * Math.cos(a) * k, R * Math.sin(a) * k];
    };
    const p = polarPath(ctx, f, 80);
    wall(ctx, p, 0, 5 * s, "rgba(250,236,192,0.88)", "rgba(88,52,14,0.9)", 1.3);
    fillIn(ctx, p, 5 * s, radial(ctx, 0, 0, R, [[0, "#cf9c46"], [0.8, "#b8842f"], [1, "#a87426"]]));
    clipIn(ctx, p, 5 * s, () => {
      granules(ctx, 0, 0, R, 420, 1.2 * s, "rgba(95,58,15,0.4)", rng);
      granules(ctx, 0, 0, R, 140, 1.4 * s, "rgba(250,220,160,0.35)", rng);
    });
    const a0 = rng.next() * TAU;
    const pos: P2[] = [];
    for (let i = 0; i < 6; i++) {
      const a = a0 + (i / 6) * TAU + rnd(rng, -0.15, 0.15);
      const d = rnd(rng, 44, 52) * s;
      pos.push([Math.cos(a) * d, Math.sin(a) * d]);
    }
    pos.push([rnd(rng, -6, 6) * s - 12 * s, rnd(rng, -6, 6) * s], [12 * s + rnd(rng, -4, 4) * s, rnd(rng, -6, 6) * s]);
    pos.forEach(([nx, ny]) => amoebaNucleus(ctx, nx, ny, 10 * s, rng, "#4e2c0c", true));
  });
}

function wetLeukocyte(ctx: Ctx, x: number, y: number, rng: Rng) {
  blob(ctx, x, y, 22, rng, 0.06, 14);
  ctx.fillStyle = "rgba(225,226,210,0.8)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(100,100,85,0.6)";
  ctx.stroke();
  granules(ctx, x, y, 19, 60, 0.9, "rgba(110,110,90,0.4)", rng);
  for (let i = 0; i < 3; i++) {
    const a = rng.next() * TAU;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 5, 0, TAU);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(90,90,75,0.55)";
    ctx.stroke();
  }
}

function charcotLeyden(ctx: Ctx, x: number, y: number, rng: Rng) {
  const L = rnd(rng, 40, 80);
  const W = L * 0.13;
  at(ctx, x, y, rng.next() * TAU, () => {
    ctx.beginPath();
    ctx.moveTo(-L / 2, 0);
    ctx.lineTo(-L * 0.25, -W);
    ctx.lineTo(L * 0.25, -W);
    ctx.lineTo(L / 2, 0);
    ctx.lineTo(L * 0.25, W);
    ctx.lineTo(-L * 0.25, W);
    ctx.closePath();
    ctx.fillStyle = "rgba(250,250,240,0.8)";
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "rgba(80,80,65,0.8)";
    ctx.stroke();
  });
}

/* ============================================================ especímenes */

export const PARASITOLOGIA: Specimen[] = [
  {
    id: "plasmodium",
    name: "Plasmodium falciparum",
    area: "parasitologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "biologia", "veterinaria", "enfermeria"],
    level: 2,
    stain: "Giemsa (gota delgada)",
    hint: "Anillos finos con un punto de cromatina dentro de los eritrocitos; gametocitos en banana.",
    explanation: "P. falciparum: trofozoítos jóvenes en anillo, a veces varios por eritrocito, y gametocitos en forma de media luna o banana.",
    slideTint: "#a7708f",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const inf: { x: number; y: number; r: number }[] = [{ x: C, y: C, r: 26 }, { x: C + 120, y: C - 70, r: 36 }];
      for (let i = 0; i < 90; i++) inf.push({ x: rng.next() * FIELD, y: rng.next() * FIELD, r: 26 });
      scatterRbc(ctx, rng, 800, inf);
      inf.forEach((p, i) => (i === 1 ? gametocyte(ctx, p.x, p.y, rng) : crenatedRing(ctx, p.x, p.y, rng)));
    }
  },
  {
    id: "plasmodium-vivax",
    name: "Plasmodium vivax",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "enfermeria"),
    level: 2,
    stain: "Giemsa (gota delgada)",
    hint: "Eritrocitos parasitados agrandados y pálidos, con granulaciones de Schüffner y trofozoíto ameboide.",
    explanation:
      "P. vivax, la especie más frecuente en el Perú, parasita reticulocitos: el eritrocito se agranda, palidece y muestra gránulos de Schüffner. Produce hipnozoítos hepáticos, por lo que requiere primaquina para evitar recaídas.",
    slideTint: "#a7708f",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const inf: Zone[] = [
        { x: C, y: C, r: 36 },
        { x: C + 150, y: C - 90, r: 36 },
        { x: C - 140, y: C + 115, r: 36 },
        { x: C + 70, y: C + 165, r: 36 }
      ];
      for (let i = 0; i < 30; i++) inf.push({ x: rng.next() * FIELD, y: rng.next() * FIELD, r: 36 });
      scatterRbc(ctx, rng, 780, inf);
      sprinklePlatelets(ctx, rng, 45);
      inf.forEach((p, i) => {
        vivaxRbc(ctx, p.x, p.y, rng, i === 0 ? 25 : 24);
        if (i === 0) amoeboid(ctx, p.x, p.y, rng, 1.15);
        else if (i === 2) vivaxGametocyte(ctx, p.x, p.y, rng);
        else if (rng.next() < 0.35) vivaxRing(ctx, p.x, p.y, rng);
        else amoeboid(ctx, p.x, p.y, rng, rnd(rng, 0.85, 1.1));
      });
    }
  },
  {
    id: "esquizonte-malaria",
    name: "Esquizonte de Plasmodium",
    area: "parasitologia",
    careers: careers("medicina", "biologia"),
    level: 3,
    stain: "Giemsa (gota delgada)",
    hint: "Eritrocito ocupado por numerosos merozoítos (punto rojo + citoplasma azul) en roseta alrededor del pigmento.",
    explanation:
      "Esquizonte maduro: los merozoítos se disponen alrededor de un grumo de pigmento malárico (hemozoína). En P. vivax hay 12 a 24 merozoítos en un eritrocito agrandado; en P. falciparum casi no se ven en sangre periférica, salvo en infecciones graves.",
    slideTint: "#a7708f",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const inf: Zone[] = [{ x: C, y: C, r: 38 }, { x: C - 160, y: C - 110, r: 36 }];
      for (let i = 0; i < 18; i++) inf.push({ x: rng.next() * FIELD, y: rng.next() * FIELD, r: 36 });
      scatterRbc(ctx, rng, 780, inf);
      sprinklePlatelets(ctx, rng, 45);
      inf.forEach((p, i) => {
        if (i === 0) schizont(ctx, p.x, p.y, rng, 16);
        else if (i === 1 || rng.next() < 0.15) schizont(ctx, p.x, p.y, rng, 12 + rng.int(8));
        else {
          vivaxRbc(ctx, p.x, p.y, rng);
          amoeboid(ctx, p.x, p.y, rng, rnd(rng, 0.85, 1.1));
        }
      });
    }
  },
  {
    id: "babesia",
    name: "Babesia sp.",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria"),
    level: 3,
    stain: "Giemsa (gota delgada)",
    hint: "Anillos pequeños y formas piriformes en eritrocitos de tamaño normal; tétrada en cruz de Malta, sin pigmento.",
    explanation:
      "Babesia (transmitida por garrapatas) se confunde con P. falciparum, pero no forma pigmento ni gametocitos y puede presentar la tétrada en cruz de Malta, patognomónica. Es frecuente en bovinos y perros, y causa anemia hemolítica en esplenectomizados.",
    slideTint: "#a7708f",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const inf: Zone[] = [{ x: C, y: C, r: 26 }, { x: C + 110, y: C + 60, r: 26 }, { x: C - 90, y: C - 80, r: 26 }];
      for (let i = 0; i < 45; i++) inf.push({ x: rng.next() * FIELD, y: rng.next() * FIELD, r: 26 });
      scatterRbc(ctx, rng, 820, inf);
      sprinklePlatelets(ctx, rng, 50);
      inf.forEach((p, i) => {
        rbc(ctx, p.x, p.y, rng);
        if (i === 0 || (i > 2 && rng.next() < 0.1)) tetrad(ctx, p.x, p.y, rng);
        else if (i === 1 || rng.next() < 0.3) {
          const a = rng.next() * TAU;
          piriform(ctx, p.x, p.y, a, 7.5);
          piriform(ctx, p.x, p.y, a + 2.3, 7.5);
        } else {
          const n = 1 + rng.int(3);
          for (let k = 0; k < n; k++) babesiaRing(ctx, p.x + rnd(rng, -7, 7), p.y + rnd(rng, -7, 7), rng);
        }
      });
      for (let i = 0; i < 10; i++) {
        const x = rng.next() * FIELD;
        const y = rng.next() * FIELD;
        if (far(x, y, 60)) babesiaRing(ctx, x, y, rng);
      }
    }
  },
  {
    id: "trypanosoma-cruzi",
    name: "Trypanosoma cruzi (tripomastigote)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria"),
    level: 2,
    stain: "Giemsa (gota delgada)",
    hint: "Flagelado extracelular en forma de C, núcleo central y cinetoplasto grande en el extremo posterior.",
    explanation:
      "Tripomastigote sanguíneo de T. cruzi, agente de la enfermedad de Chagas (transmitida por triatominos, presente en el sur del Perú). Su cinetoplasto voluminoso y la forma en C lo distinguen de T. rangeli; se busca en sangre en la fase aguda.",
    slideTint: "#a7708f",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t2 = { x: C - 300, y: C + 230 };
      scatterRbc(ctx, rng, 820, [{ x: C, y: C, r: 62 }, { x: t2.x, y: t2.y, r: 60 }]);
      sprinklePlatelets(ctx, rng, 50);
      trypo(ctx, C, C, rng.next() * TAU, rng);
      trypo(ctx, t2.x, t2.y, rng.next() * TAU, rng);
    }
  },
  {
    id: "leishmania",
    name: "Leishmania sp. (amastigotes)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria"),
    level: 2,
    stain: "Giemsa (frotis de lesión)",
    hint: "Macrófago repleto de cuerpos ovales pequeños, cada uno con núcleo y un cinetoplasto en bastón.",
    explanation:
      "Amastigotes de Leishmania dentro de un macrófago, obtenidos por raspado del borde de la úlcera. En el Perú causa la uta (cutánea andina) y la espundia (mucocutánea); el cinetoplasto en barra los distingue de Histoplasma.",
    slideTint: "#9f7397",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng, "#f1e9ee");
      scatterRbc(ctx, rng, 260, [{ x: C, y: C, r: 130 }]);
      for (let i = 0; i < 8; i++) {
        const x = rng.next() * FIELD;
        const y = rng.next() * FIELD;
        if (!far(x, y, 260)) continue;
        if (rng.next() > 0.5) neutrophil(ctx, x, y, rng);
        else lymphocyte(ctx, x, y, rng);
      }
      // macrófago
      blob(ctx, C, C, 96, rng, 0.1, 14);
      ctx.fillStyle = radial(ctx, C, C, 96, [[0, "#d9d2ea"], [0.85, "#cbc1e2"], [1, "#b4a8d6"]]);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(110,80,140,0.4)";
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.15;
      granules(ctx, C, C, 96, 200, 1.4, "#6a5aa0", rng);
      ctx.restore();
      const nx = C - 40;
      const ny = C - 32;
      blob(ctx, nx, ny, 30, rng, 0.12, 12);
      ctx.fillStyle = nucleusFill(ctx, nx, ny, 32, true);
      ctx.fill();
      chromatin(ctx, nx, ny, 26, rng, 60);
      let n = 0;
      let tries = 0;
      const placed: P2[] = [];
      while (n < 30 && tries < 600) {
        tries++;
        const a = rng.next() * TAU;
        const d = Math.sqrt(rng.next()) * 82;
        const x = C + Math.cos(a) * d;
        const y = C + Math.sin(a) * d;
        if (Math.hypot(x - nx, y - ny) < 38) continue;
        if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 13)) continue;
        placed.push([x, y]);
        amastigote(ctx, x, y, rng);
        n++;
      }
      for (let i = 0; i < 9; i++) {
        const a = rng.next() * TAU;
        const d = rnd(rng, 112, 200);
        amastigote(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rng);
      }
    }
  },
  {
    id: "microfilaria",
    name: "Microfilaria",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria"),
    level: 2,
    stain: "Giemsa (gota delgada)",
    hint: "Larva larga y delgada entre los eritrocitos, con una columna de núcleos y vaina.",
    explanation:
      "Microfilaria en sangre periférica: la presencia de vaina, el espacio cefálico y la distribución de núcleos en la cola permiten identificar la especie (p. ej. Wuchereria bancrofti, Mansonella). Algunas tienen periodicidad nocturna, por lo que importa la hora de la toma.",
    slideTint: "#a7708f",
    minMag: 10,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const ang = rnd(rng, -0.6, 0.6);
      const ph = rng.next() * TAU;
      const L = 1150;
      const v = (s: number) => 70 * Math.sin(s * TAU * 1.3 + ph) + 28 * Math.sin(s * TAU * 2.7 + ph * 0.5);
      const v0 = v(0.5);
      const pos = (s: number): P2 => {
        const u = (s - 0.5) * L;
        const w = v(s) - v0;
        return [C + u * Math.cos(ang) - w * Math.sin(ang), C + u * Math.sin(ang) + w * Math.cos(ang)];
      };
      const W = 30;
      const width = (t: number) => (t < 0.03 ? W * (0.6 + (t / 0.03) * 0.4) : t > 0.8 ? W * Math.max(0.14, 1 - ((t - 0.8) / 0.2) * 0.86) : W);
      const avoid: Zone[] = [];
      for (let i = 0; i <= 200; i++) {
        const [x, y] = pos(-0.02 + (i / 200) * 1.08);
        avoid.push({ x, y, r: 36 });
      }
      scatterRbc(ctx, rng, 820, avoid);
      sprinklePlatelets(ctx, rng, 50);
      // vaina
      ribbon(ctx, sample(pos, -0.015, 1.05, 260), (t) => Math.max(16, (t < 0.95 ? width(Math.min(1, t * 1.065)) : 16) + 10));
      ctx.fillStyle = "rgba(232,222,242,0.6)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(120,100,160,0.5)";
      ctx.stroke();
      // cuerpo
      const fr = ribbon(ctx, sample(pos, 0, 1, 900), width);
      ctx.fillStyle = "#b6a6da";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(90,60,140,0.55)";
      ctx.stroke();
      // columna de núcleos
      fr.forEach((f, i) => {
        if (f.t < 0.045 || f.t > 0.965) return;
        if ((f.t > 0.2 && f.t < 0.215) || (f.t > 0.82 && f.t < 0.828)) return; // anillo nervioso y poro anal
        if (i % 2) return;
        const k = 2 + rng.int(2);
        for (let j = 0; j < k; j++) {
          const o = rnd(rng, -0.36, 0.36) * f.w;
          ctx.beginPath();
          ctx.ellipse(f.x + f.nx * o, f.y + f.ny * o, 2.8, 2, rng.next() * TAU, 0, TAU);
          ctx.fillStyle = rng.next() > 0.5 ? "#3e1f78" : "#53308f";
          ctx.fill();
        }
      });
    }
  },
  {
    id: "ascaris-fertil",
    name: "Ascaris lumbricoides (huevo fértil)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "enfermeria", "nutricion"),
    level: 1,
    stain: "Examen directo con suero fisiológico",
    hint: "Huevo ovalado pardo con cubierta externa mamelonada, cáscara gruesa y un cigoto sin segmentar.",
    explanation:
      "Huevo fértil de A. lumbricoides (45–75 µm): capa albuminosa mamelonada teñida por la bilis, cubierta gruesa y masa germinal única. Es la geohelmintiasis más frecuente en niños; se trata con albendazol o mebendazol.",
    slideTint: "#c9b98a",
    minMag: 10,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 180);
      ascarisFertile(ctx, C - 430, C + 400, rng.next() * TAU, rng, 0.95);
      ascarisFertile(ctx, C, C, rng.next() * TAU, rng);
    }
  },
  {
    id: "ascaris-infertil",
    name: "Ascaris lumbricoides (huevo infértil)",
    area: "parasitologia",
    careers: careers("medicina", "biologia"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Huevo más largo y estrecho, mamelones irregulares y contenido de gránulos refringentes desordenados.",
    explanation:
      "Huevo infértil de Ascaris (hasta 90 µm), puesto por hembras no fecundadas: más alargado, con cubierta delgada y lleno de gránulos refringentes. Tiene el mismo valor diagnóstico que el fértil, pero es fácil confundirlo con detritos.",
    slideTint: "#c9b98a",
    minMag: 10,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 230);
      ascarisInfertile(ctx, C, C, rng.next() * TAU, rng);
    }
  },
  {
    id: "trichuris",
    name: "Trichuris trichiura (huevo)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "enfermeria"),
    level: 1,
    stain: "Examen directo con suero fisiológico",
    hint: "Huevo pardo en forma de barril o limón con un tapón hialino en cada polo.",
    explanation:
      "Huevo de T. trichiura (50–55 µm), con dos tapones mucosos polares. Las infecciones intensas producen colitis, disentería y prolapso rectal en niños; con frecuencia coexiste con Ascaris.",
    slideTint: "#c9b98a",
    minMag: 10,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 160);
      trichurisEgg(ctx, C + 420, C - 380, rng.next() * TAU, rng);
      trichurisEgg(ctx, C - 360, C + 330, rng.next() * TAU, rng);
      trichurisEgg(ctx, C, C, rng.next() * TAU, rng);
    }
  },
  {
    id: "uncinaria",
    name: "Uncinaria (huevo de Ancylostoma / Necator)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Huevo ovalado de cáscara muy fina e incolora, espacio claro y embrión segmentado en blastómeros.",
    explanation:
      "Huevo de uncinaria (60–75 µm): cubierta delgada transparente y embrión en 4 a 8 blastómeros. Ancylostoma y Necator no se distinguen por el huevo; causan anemia ferropénica por pérdida crónica de sangre intestinal.",
    slideTint: "#c9b98a",
    minMag: 10,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 180);
      hookwormEgg(ctx, C + 400, C + 380, rng.next() * TAU, rng, 4);
      hookwormEgg(ctx, C, C, rng.next() * TAU, rng, 8);
    }
  },
  {
    id: "enterobius",
    name: "Enterobius vermicularis (huevo)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "enfermeria"),
    level: 1,
    stain: "Test de Graham (cinta adhesiva)",
    hint: "Huevos incoloros, asimétricos (aplanados de un lado, en D), con larva en su interior, sobre cinta adhesiva.",
    explanation:
      "Huevo de oxiuro (50–60 µm), aplanado en un lado. La hembra desova en la región perianal durante la noche, por eso se diagnostica con el test de Graham por la mañana, antes del aseo; produce prurito anal en niños.",
    slideTint: "#d9dccf",
    minMag: 10,
    draw: (ctx, rng) => {
      tapeBackground(ctx, rng, 280);
      enterobiusEgg(ctx, C + 200, C - 170, rng.next() * TAU, rng);
      enterobiusEgg(ctx, C - 220, C + 150, rng.next() * TAU, rng);
      enterobiusEgg(ctx, C, C, rng.next() * TAU, rng);
    }
  },
  {
    id: "taenia",
    name: "Taenia sp. (huevo)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria", "nutricion"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Huevo esférico con embrióforo grueso, pardo y radialmente estriado; oncosfera con seis ganchos.",
    explanation:
      "Huevo de Taenia (30–35 µm): embrióforo estriado y oncosfera hexacanta. No permite distinguir T. solium de T. saginata; los huevos de T. solium ingeridos causan cisticercosis, endémica en la sierra del Perú.",
    slideTint: "#c9b98a",
    minMag: 40,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 140);
      taeniaEgg(ctx, C + 230, C - 260, rng, 0.95);
      taeniaEgg(ctx, C - 280, C + 210, rng, 1.02);
      taeniaEgg(ctx, C, C, rng);
    }
  },
  {
    id: "hymenolepis-nana",
    name: "Hymenolepis nana (huevo)",
    area: "parasitologia",
    careers: careers("medicina", "biologia"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Huevo incoloro de doble membrana; la interna tiene mamelones polares de los que salen filamentos.",
    explanation:
      "Huevo de H. nana (30–50 µm): oncosfera con seis ganchos y filamentos polares entre ambas membranas, que lo distinguen de H. diminuta. Es la cestodiasis más frecuente en niños y puede autoinfectar sin huésped intermediario.",
    slideTint: "#c9b98a",
    minMag: 40,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 160);
      hymenolepisEgg(ctx, C - 300, C - 250, rng.next() * TAU, rng);
      hymenolepisEgg(ctx, C, C, rng.next() * TAU, rng);
    }
  },
  {
    id: "fasciola",
    name: "Fasciola hepatica (huevo)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Huevo muy grande, ovalado, amarillo-pardo, con opérculo en un polo y lleno de células vitelinas.",
    explanation:
      "Huevo de F. hepatica (130–150 µm), operculado y no embrionado. La fasciolosis es hiperendémica en valles andinos del Perú (Cajamarca, Junín, Puno) por consumo de berros; el ganado es el reservorio principal. Se trata con triclabendazol.",
    slideTint: "#c9b98a",
    minMag: 10,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 360);
      fasciolaEgg(ctx, C, C, rnd(rng, -0.6, 0.6), rng);
    }
  },
  {
    id: "giardia-trofozoito",
    name: "Giardia lamblia (trofozoíto)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "enfermeria", "veterinaria", "nutricion"),
    level: 2,
    stain: "Tinción tricrómica",
    hint: "Protozoo en forma de pera con dos núcleos anteriores y cuerpos medianos que semejan una cara.",
    explanation:
      "Trofozoíto de G. lamblia (10–20 µm), simétrico bilateral, con disco suctorio, dos núcleos, axonemas y cuatro pares de flagelos. Se adhiere a la mucosa duodenal y produce diarrea con malabsorción y esteatorrea.",
    slideTint: "#7fa79a",
    minMag: 100,
    draw: (ctx, rng) => {
      trichromeBackground(ctx, rng, 220);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + rnd(rng, -0.3, 0.3);
        const d = rnd(rng, 150, 420);
        giardiaTroph(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rng.next() * TAU, rng);
      }
      giardiaTroph(ctx, C, C, rng.next() * TAU, rng);
    }
  },
  {
    id: "giardia-quiste",
    name: "Giardia lamblia (quiste)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "enfermeria", "nutricion"),
    level: 2,
    stain: "Examen directo con lugol",
    hint: "Quiste ovalado pequeño, citoplasma retraído de la pared, cuatro núcleos en un polo y axonemas.",
    explanation:
      "Quiste de G. lamblia (8–12 µm), forma infectante que se elimina en heces y se transmite por agua o alimentos contaminados. El lugol resalta núcleos y fibrillas; se recomienda examinar tres muestras seriadas.",
    slideTint: "#b8913f",
    minMag: 40,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, true, 90);
      for (let i = 0; i < 8; i++) {
        const a = rng.next() * TAU;
        const d = rnd(rng, 90, 380);
        giardiaCyst(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rng.next() * TAU, rng);
      }
      giardiaCyst(ctx, C, C, rng.next() * TAU, rng);
    }
  },
  {
    id: "histolytica",
    name: "Entamoeba histolytica (trofozoíto hematófago)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "enfermeria"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Ameba con seudópodo hialino, endoplasma granular y eritrocitos fagocitados en su interior.",
    explanation:
      "Trofozoíto de E. histolytica con eritrocitos ingeridos: es el único hallazgo que la diferencia de E. dispar en el examen directo. Causa disentería amebiana y absceso hepático; la muestra debe observarse fresca, antes de 30 minutos.",
    slideTint: "#c9b98a",
    minMag: 40,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 140);
      // moco con sangre y leucocitos
      for (let i = 0; i < 160; i++) {
        const x = rng.next() * FIELD;
        const y = rng.next() * FIELD;
        if (far(x, y, 130)) wetRbc(ctx, x, y, rnd(rng, 14, 17));
      }
      for (let i = 0; i < 12; i++) {
        const x = rng.next() * FIELD;
        const y = rng.next() * FIELD;
        if (far(x, y, 160)) wetLeukocyte(ctx, x, y, rng);
      }
      for (let i = 0; i < 4; i++) {
        const x = rng.next() * FIELD;
        const y = rng.next() * FIELD;
        if (far(x, y, 180)) charcotLeyden(ctx, x, y, rng);
      }
      const a = rng.next() * TAU;
      const px = C + Math.cos(a) * 66;
      const py = C + Math.sin(a) * 66;
      // seudópodo hialino
      blob(ctx, px, py, 34, rng, 0.15, 10);
      ctx.fillStyle = "rgba(238,242,230,0.92)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(100,105,85,0.6)";
      ctx.stroke();
      blob(ctx, C, C, 72, rng, 0.16, 12);
      ctx.fillStyle = radial(ctx, C, C, 72, [[0, "rgba(205,210,188,0.95)"], [0.85, "rgba(212,216,196,0.95)"], [1, "rgba(228,232,215,0.95)"]]);
      ctx.fill();
      ctx.strokeStyle = "rgba(95,100,80,0.65)";
      ctx.stroke();
      ctx.save();
      ctx.clip();
      granules(ctx, C, C, 70, 900, 1.1, "rgba(105,110,88,0.35)", rng);
      ctx.restore();
      // eritrocitos fagocitados en vacuolas
      for (let i = 0; i < 4; i++) {
        const b = a + Math.PI + (i - 1.5) * 0.9;
        const d = rnd(rng, 22, 44);
        const ex = C + Math.cos(b) * d;
        const ey = C + Math.sin(b) * d;
        ctx.beginPath();
        ctx.arc(ex, ey, 15, 0, TAU);
        ctx.fillStyle = "rgba(248,250,240,0.6)";
        ctx.fill();
        wetRbc(ctx, ex, ey, rnd(rng, 11, 13), "rgba(205,150,90,0.8)");
      }
      // núcleo con cariosoma central (tenue en fresco)
      const nx = C + Math.cos(a) * 20;
      const ny = C + Math.sin(a) * 20;
      ctx.beginPath();
      ctx.arc(nx, ny, 12, 0, TAU);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "rgba(85,90,70,0.6)";
      ctx.stroke();
      ctx.fillStyle = "rgba(85,90,70,0.6)";
      ctx.beginPath();
      ctx.arc(nx, ny, 2.4, 0, TAU);
      ctx.fill();
    }
  },
  {
    id: "entamoeba-coli",
    name: "Entamoeba coli (quiste)",
    area: "parasitologia",
    careers: careers("medicina", "biologia"),
    level: 2,
    stain: "Examen directo con lugol",
    hint: "Quiste esférico grande con ocho núcleos de cariosoma excéntrico y cromatina periférica irregular.",
    explanation:
      "Quiste maduro de E. coli (15–25 µm) con hasta 8 núcleos; E. histolytica tiene como máximo 4. Es una ameba comensal no patógena, pero su hallazgo indica contaminación fecal de agua o alimentos.",
    slideTint: "#b8913f",
    minMag: 40,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, true, 140);
      coliCyst(ctx, C - 380, C + 330, rng, 0.88);
      coliCyst(ctx, C + 360, C - 290, rng, 0.92);
      coliCyst(ctx, C, C, rng);
    }
  },
  {
    id: "balantidium",
    name: "Balantidium coli (trofozoíto)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Protozoo ovoide muy grande cubierto de cilios, con citostoma anterior y macronúcleo arriñonado.",
    explanation:
      "B. coli es el único ciliado patógeno del ser humano y el protozoo intestinal más grande (50–100 µm). El cerdo es el reservorio; puede causar disentería y úlceras colónicas similares a las amebianas.",
    slideTint: "#c9b98a",
    minMag: 10,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 220);
      const rx = 150;
      const ry = 112;
      const f = (a: number): P2 => [rx * Math.cos(a), ry * Math.sin(a) * (1 + 0.12 * Math.cos(a))];
      at(ctx, C, C, rng.next() * TAU, () => {
        // cilios
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = "rgba(105,115,85,0.55)";
        const N = 340;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * TAU;
          const [x, y] = f(a);
          const d = Math.hypot(x, y);
          const l = rnd(rng, 6, 9);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (x / d) * l + rnd(rng, -2, 2), y + (y / d) * l + rnd(rng, -2, 2));
          ctx.stroke();
        }
        const p = polarPath(ctx, f, 110);
        fillIn(ctx, p, 0, radial(ctx, 0, 0, rx, [[0, "rgba(212,216,182,0.95)"], [0.85, "rgba(196,202,162,0.95)"], [1, "rgba(180,186,145,0.95)"]]));
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = "rgba(80,88,60,0.8)";
        ctx.beginPath();
        p(0);
        ctx.stroke();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = "rgba(80,88,60,0.45)";
        ctx.beginPath();
        p(4);
        ctx.stroke();
        clipIn(ctx, p, 4, () => {
          // hileras de cilios (estriación fina)
          ctx.lineWidth = 0.6;
          ctx.strokeStyle = "rgba(110,118,85,0.25)";
          for (let k = -ry; k < ry; k += 9) {
            ctx.beginPath();
            ctx.moveTo(-rx, k - 30);
            ctx.quadraticCurveTo(0, k + 20, rx, k - 30);
            ctx.stroke();
          }
          granules(ctx, 0, 0, rx, 700, 1.3, "rgba(95,105,70,0.35)", rng);
          // vacuolas alimenticias
          for (let i = 0; i < 12; i++) {
            const x = rnd(rng, -rx * 0.7, rx * 0.7);
            const y = rnd(rng, -ry * 0.7, ry * 0.7);
            const r = rnd(rng, 5, 9);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, TAU);
            ctx.fillStyle = "rgba(235,238,220,0.7)";
            ctx.fill();
            ctx.lineWidth = 0.8;
            ctx.strokeStyle = "rgba(90,95,70,0.5)";
            ctx.stroke();
            ctx.fillStyle = "rgba(120,110,70,0.7)";
            ctx.beginPath();
            ctx.arc(x + 1, y + 1, r * 0.35, 0, TAU);
            ctx.fill();
          }
          // vacuolas contráctiles
          for (const [x, y] of [[70, -45], [40, 58]] as P2[]) {
            ctx.beginPath();
            ctx.arc(x, y, 12, 0, TAU);
            ctx.fillStyle = "rgba(248,252,245,0.9)";
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = "rgba(100,108,80,0.55)";
            ctx.stroke();
          }
        });
        // citostoma / peristoma en el polo anterior (más estrecho)
        ctx.beginPath();
        ctx.moveTo(-rx * 0.97, -16);
        ctx.quadraticCurveTo(-rx + 30, -10, -rx + 48, 0);
        ctx.quadraticCurveTo(-rx + 30, 10, -rx * 0.97, 14);
        ctx.closePath();
        ctx.fillStyle = "rgba(235,238,218,0.9)";
        ctx.fill();
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = "rgba(75,82,55,0.85)";
        ctx.stroke();
        // macronúcleo arriñonado y micronúcleo
        at(ctx, 20, 4, rnd(rng, -0.5, 0.5), () => {
          ctx.beginPath();
          ctx.moveTo(-36, 0);
          ctx.bezierCurveTo(-36, -24, 36, -24, 36, 0);
          ctx.bezierCurveTo(36, 17, 15, 19, 8, 10);
          ctx.quadraticCurveTo(0, 4, -8, 10);
          ctx.bezierCurveTo(-15, 19, -36, 17, -36, 0);
          ctx.closePath();
          ctx.fillStyle = radial(ctx, 0, -4, 36, [[0, "rgba(160,168,125,0.85)"], [1, "rgba(130,140,98,0.85)"]]);
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = "rgba(60,68,42,0.85)";
          ctx.stroke();
          ctx.save();
          ctx.clip();
          granules(ctx, 0, -4, 34, 120, 1.2, "rgba(60,68,40,0.45)", rng);
          ctx.restore();
          ctx.beginPath();
          ctx.arc(0, 14, 5.5, 0, TAU);
          ctx.fillStyle = "rgba(110,118,80,0.9)";
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.stroke();
        });
      });
    }
  },
  {
    id: "strongyloides",
    name: "Strongyloides stercoralis (larva rabditiforme)",
    area: "parasitologia",
    careers: careers("medicina", "biologia"),
    level: 2,
    stain: "Examen directo con suero fisiológico",
    hint: "Larva móvil con cápsula bucal corta, esófago con bulbo y primordio genital prominente a mitad del cuerpo.",
    explanation:
      "Larva rabditiforme de S. stercoralis (180–380 µm): la cápsula bucal corta y el primordio genital grande la diferencian de la larva de uncinaria. Puede autoinfectar y causar hiperinfección grave en pacientes con corticoides o HTLV-1.",
    slideTint: "#c9b98a",
    minMag: 10,
    draw: (ctx, rng) => {
      stoolBackground(ctx, rng, false, 160);
      const ang = rng.next() * TAU;
      const ph = rng.next() * TAU;
      const L = 1120;
      const v = (s: number) => 90 * Math.sin(s * TAU * 1.1 + ph) + 25 * Math.sin(s * TAU * 2.3 + ph);
      const v0 = v(0.5);
      const pos = (s: number): P2 => {
        const u = (s - 0.5) * L;
        const w = v(s) - v0;
        return [C + u * Math.cos(ang) - w * Math.sin(ang), C + u * Math.sin(ang) + w * Math.cos(ang)];
      };
      const W = 64;
      const width = (t: number) =>
        t < 0.04 ? W * (0.55 + 0.45 * Math.sqrt(t / 0.04)) : t > 0.75 ? W * Math.max(0.05, 1 - ((t - 0.75) / 0.25) * 0.95) : W;
      const fr = ribbon(ctx, sample(pos, 0, 1, 420), width);
      ctx.fillStyle = "rgba(222,224,202,0.92)";
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "rgba(78,84,62,0.85)";
      ctx.stroke();
      ribbon(ctx, sample(pos, 0.004, 0.996, 420), (t) => Math.max(1, width(t) - 7));
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255,255,245,0.55)";
      ctx.stroke();
      // granulación del cuerpo
      fr.forEach((f) => {
        for (let j = 0; j < 3; j++) {
          const o = rnd(rng, -0.4, 0.4) * f.w;
          ctx.fillStyle = "rgba(110,115,85,0.3)";
          ctx.beginPath();
          ctx.arc(f.x + f.nx * o, f.y + f.ny * o, 0.6 + rng.next() * 0.9, 0, TAU);
          ctx.fill();
        }
      });
      // intestino
      const gut = ribbon(ctx, sample(pos, 0.27, 0.86, 260), (t) => width(0.27 + t * 0.59) * 0.48 * Math.min(1, t * 12, (1 - t) * 10 + 0.2));
      ctx.fillStyle = "rgba(160,160,122,0.55)";
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = "rgba(90,92,65,0.5)";
      ctx.stroke();
      gut.forEach((f) => {
        const o = rnd(rng, -0.4, 0.4) * f.w;
        ctx.fillStyle = "rgba(85,85,55,0.5)";
        ctx.beginPath();
        ctx.arc(f.x + f.nx * o, f.y + f.ny * o, 1 + rng.next() * 1.2, 0, TAU);
        ctx.fill();
      });
      // esófago rabditiforme (cuerpo, istmo y bulbo)
      const esW = (t: number) => W * (t < 0.62 ? 0.3 : t < 0.78 ? 0.3 - ((t - 0.62) / 0.16) * 0.13 : 0.17 + Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.36);
      ribbon(ctx, sample(pos, 0.018, 0.26, 120), esW);
      ctx.fillStyle = "rgba(196,196,170,0.85)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(85,88,62,0.75)";
      ctx.stroke();
      // cápsula bucal corta
      ribbon(ctx, sample(pos, 0, 0.018, 10), () => 5);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "rgba(70,72,50,0.9)";
      ctx.stroke();
      // primordio genital prominente
      const g = fr[Math.round(0.55 * (fr.length - 1))];
      const gx = g.x + g.nx * g.w * 0.3;
      const gy = g.y + g.ny * g.w * 0.3;
      const ga = Math.atan2(g.ny, g.nx) + Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 26, 11, ga, 0, TAU);
      ctx.fillStyle = "rgba(240,240,222,0.95)";
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "rgba(70,74,52,0.85)";
      ctx.stroke();
      for (let k = -1.5; k <= 1.5; k++) {
        ctx.fillStyle = "rgba(95,98,70,0.75)";
        ctx.beginPath();
        ctx.arc(gx + Math.cos(ga) * k * 11, gy + Math.sin(ga) * k * 11, 2.6, 0, TAU);
        ctx.fill();
      }
    }
  },
  {
    id: "cryptosporidium",
    name: "Cryptosporidium sp. (ooquistes)",
    area: "parasitologia",
    careers: careers("medicina", "biologia", "veterinaria", "nutricion"),
    level: 3,
    stain: "Ziehl-Neelsen modificado",
    hint: "Esferas pequeñas (4–6 µm) ácido-alcohol resistentes, rojo-fucsia y de intensidad variable, sobre fondo azul.",
    explanation:
      "Ooquistes de Cryptosporidium: se tiñen de rojo con la técnica de Kinyoun o ZN modificado, mientras las levaduras y bacterias quedan azules. Causa diarrea autolimitada en niños y crónica y grave en pacientes con VIH/sida.",
    slideTint: "#8fa6c4",
    minMag: 100,
    draw: (ctx, rng) => {
      znBackground(ctx, rng);
      const oo = (x: number, y: number, main = false) => {
        const r = main ? 12 : rnd(rng, 10, 13);
        const kind = main ? 0 : rng.next();
        ctx.save();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.beginPath();
        ctx.arc(x, y, r + 1.8, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        if (kind < 0.75) ctx.fillStyle = radial(ctx, x, y, r, [[0, "#e8668a"], [0.8, "#cc3f68"], [1, "#b8325a"]]);
        else if (kind < 0.92) ctx.fillStyle = "rgba(236,150,178,0.85)";
        else ctx.fillStyle = "rgba(238,242,248,0.7)";
        ctx.fill();
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = kind < 0.92 ? "rgba(140,25,60,0.7)" : "rgba(60,90,160,0.6)";
        ctx.stroke();
        // esporozoítos y gránulos internos
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(110,15,45,0.6)";
        for (let k = 0; k < 2 + rng.int(2); k++) {
          const a = rng.next() * TAU;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * 3, y + Math.sin(a) * 3, r * 0.5, a, a + 1.4);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(90,10,40,0.7)";
        ctx.beginPath();
        ctx.arc(x + rnd(rng, -3, 3), y + rnd(rng, -3, 3), 1.6, 0, TAU);
        ctx.fill();
        ctx.restore();
      };
      const placed: P2[] = [[C, C]];
      let tries = 0;
      while (placed.length < 40 && tries < 2000) {
        tries++;
        const near = placed.length < 14;
        const a = rng.next() * TAU;
        const d = near ? rnd(rng, 35, 170) : rnd(rng, 120, 760);
        const x = C + Math.cos(a) * d;
        const y = C + Math.sin(a) * d;
        if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 30)) continue;
        placed.push([x, y]);
      }
      placed.forEach(([x, y], i) => oo(x, y, i === 0));
    }
  }
];
