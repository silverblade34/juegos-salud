import type { Rng } from "@/core/rng";
import type { CareerId } from "@/core/content/schema";
import type { Specimen } from "./types";
import { FIELD, C, TAU, blob, granules } from "./primitives";
import { rand, scatterOut } from "./uroanalisis";

type Ctx = CanvasRenderingContext2D;

const MB_CORE: CareerId[] = ["laboratorio-clinico", "tecnologia-medica", "biologia", "medicina"];
const MB_WIDE: CareerId[] = [...MB_CORE, "enfermeria", "farmacia"];

/** Gram positivo: violeta intenso */
const GPC = ["#3c1d74", "#47248a", "#33186a", "#4f2c92"];
/** Gram negativo: rosado-rojo (safranina) */
const GNC = ["#c2416a", "#b8395f", "#cc5279", "#ad3358"];

/* ------------------------------------------------------------- fondos */

function strands(ctx: Ctx, rng: Rng, n: number, wide: string, thin: string) {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x0 = rng.next() * FIELD;
    const y0 = rng.next() * FIELD;
    const p = new Path2D();
    p.moveTo(x0, y0);
    p.bezierCurveTo(x0 + rand(rng, -600, 600), y0 + rand(rng, -600, 600), x0 + rand(rng, -600, 600), y0 + rand(rng, -600, 600), x0 + rand(rng, -900, 900), y0 + rand(rng, -900, 900));
    ctx.lineWidth = 30 + rng.next() * 60;
    ctx.strokeStyle = wide;
    ctx.stroke(p);
    ctx.strokeStyle = thin;
    for (let k = 0; k < 3; k++) {
      ctx.save();
      ctx.translate(rand(rng, -14, 14), rand(rng, -14, 14));
      ctx.lineWidth = 0.8 + rng.next() * 1.6;
      ctx.stroke(p);
      ctx.restore();
    }
  }
  ctx.restore();
}

function patches(ctx: Ctx, rng: Rng, n: number, a: string, b: string) {
  for (let i = 0; i < n; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = 120 + rng.next() * 300;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng.next() > 0.5 ? a : b);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function specks(ctx: Ctx, rng: Rng, n: number, rgb: string) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${rgb},${0.06 + rng.next() * 0.14})`;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.5 + rng.next() * 1.6, 0, TAU);
    ctx.fill();
  }
}

/** Fondo de frotis Gram: rosado pálido con moco y detritus */
function gramBg(ctx: Ctx, rng: Rng, mucus = 6, base = "#f5e4e8") {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, FIELD, FIELD);
  patches(ctx, rng, 30, "rgba(232,170,190,0.13)", "rgba(252,244,246,0.3)");
  strands(ctx, rng, mucus, "rgba(228,170,190,0.12)", "rgba(205,120,150,0.22)");
  specks(ctx, rng, 1400, "190,100,130");
}

/* ------------------------------------------------------------- células */

function gramNeutrophil(ctx: Ctx, x: number, y: number, rng: Rng, r = 28) {
  blob(ctx, x, y, r, rng, 0.07, 16);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(246,214,224,0.9)");
  g.addColorStop(1, "rgba(226,176,196,0.9)");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(190,110,140,0.4)";
  ctx.stroke();
  const lobes = 3 + rng.int(2);
  const pts: [number, number][] = [];
  const a0 = rng.next() * TAU;
  for (let i = 0; i < lobes; i++) {
    const a = a0 + (i / (lobes - 1)) * 3.2 + (rng.next() - 0.5) * 0.3;
    pts.push([x + Math.cos(a) * r * 0.48, y + Math.sin(a) * r * 0.42]);
  }
  ctx.strokeStyle = "#9e2c52";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  pts.forEach(([px, py]) => {
    blob(ctx, px, py, r * 0.25 + rng.next() * 1.5, rng, 0.2, 10);
    const ng = ctx.createRadialGradient(px - 2, py - 2, 0, px, py, r * 0.3);
    ng.addColorStop(0, "#cf5479");
    ng.addColorStop(1, "#8e2446");
    ctx.fillStyle = ng;
    ctx.fill();
  });
}

function gramEpithelial(ctx: Ctx, x: number, y: number, r: number, rng: Rng) {
  blob(ctx, x, y, r, rng, 0.22, 8);
  ctx.fillStyle = "rgba(240,198,212,0.55)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(190,110,140,0.4)";
  ctx.stroke();
  ctx.save();
  ctx.clip();
  granules(ctx, x, y, r, 80, 1, "rgba(200,110,140,0.2)", rng);
  ctx.restore();
  blob(ctx, x + rand(rng, -r * 0.1, r * 0.1), y + rand(rng, -r * 0.1, r * 0.1), 8, rng, 0.1, 10);
  ctx.fillStyle = "#b23a62";
  ctx.fill();
}

/* ----------------------------------------------------------- bacterias */

function coccus(ctx: Ctx, x: number, y: number, r: number, col: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, TAU);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill();
}

function staphCluster(ctx: Ctx, x: number, y: number, n: number, rng: Rng) {
  const pts: [number, number][] = [[0, 0]];
  let k = 0;
  while (pts.length < n && k < n * 30) {
    k++;
    const [bx, by] = pts[rng.int(pts.length)];
    const a = rng.next() * TAU;
    const d = 4.4 + rng.next() * 0.6;
    const px = bx + Math.cos(a) * d;
    const py = by + Math.sin(a) * d;
    if (pts.every(([qx, qy]) => Math.hypot(qx - px, qy - py) >= 4.2)) pts.push([px, py]);
  }
  const col = rng.pick(GPC);
  pts.forEach(([px, py]) => coccus(ctx, x + px, y + py, 2.3 + rng.next() * 0.3, col));
}

function strepChain(ctx: Ctx, x: number, y: number, n: number, rng: Rng, col = rng.pick(GPC)) {
  let a = rng.next() * TAU;
  let px = x;
  let py = y;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.ellipse(px, py, 2.2, 2.6, a, 0, TAU);
    ctx.fillStyle = col;
    ctx.fill();
    const step = i % 2 === 0 ? 4.5 : 5.4;
    px += Math.cos(a) * step;
    py += Math.sin(a) * step;
    a += (rng.next() - 0.5) * 0.32;
  }
}

function rod(ctx: Ctx, x: number, y: number, a: number, len: number, w: number, col: string) {
  const h = Math.max(0.01, (len - w) / 2);
  const dx = Math.cos(a) * h;
  const dy = Math.sin(a) * h;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - dx, y - dy);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineWidth = w;
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.lineWidth = w * 0.3;
  ctx.strokeStyle = "rgba(255,230,240,0.2)";
  ctx.stroke();
}

/** Diplococo lanceolado (neumococo) con halo capsular claro */
function lancetDiplo(ctx: Ctx, x: number, y: number, a: number, col: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 7, 0, 0, TAU);
  ctx.fillStyle = "rgba(255,250,252,0.7)";
  ctx.fill();
  for (const s of [1, -1]) {
    ctx.save();
    ctx.scale(s, 1);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.quadraticCurveTo(4.5, -2.7, 2.2, -2.4);
    ctx.quadraticCurveTo(0.3, -2.0, 0.5, 0);
    ctx.quadraticCurveTo(0.3, 2.0, 2.2, 2.4);
    ctx.quadraticCurveTo(4.5, 2.7, 7, 0);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Diplococo reniforme (Neisseria): caras cóncavas enfrentadas */
function beanDiplo(ctx: Ctx, x: number, y: number, a: number, col: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = col;
  for (const s of [1, -1]) {
    ctx.save();
    ctx.scale(s, 1);
    ctx.beginPath();
    ctx.moveTo(0.6, -2.6);
    ctx.quadraticCurveTo(1.6, 0, 0.6, 2.6);
    ctx.bezierCurveTo(4.9, 2.9, 4.9, -2.9, 0.6, -2.6);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function fusiform(ctx: Ctx, x: number, y: number, a: number, len: number, col: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.quadraticCurveTo(0, -2.6, len / 2, 0);
  ctx.quadraticCurveTo(0, 2.6, -len / 2, 0);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.restore();
}

function wavy(ctx: Ctx, x: number, y: number, a: number, len: number, amp: number, waves: number, lw: number, col: string) {
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const u = (t - 0.5) * len;
    const v = Math.sin(t * TAU * waves) * amp;
    const px = x + Math.cos(a) * u - Math.sin(a) * v;
    const py = y + Math.sin(a) * u + Math.cos(a) * v;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.lineWidth = lw;
  ctx.lineCap = "round";
  ctx.strokeStyle = col;
  ctx.stroke();
}

/** Bacilo gram positivo grande "en vagón" con espora subterminal opcional */
function boxcar(ctx: Ctx, x: number, y: number, a: number, len: number, rng: Rng, spore: boolean) {
  const w = 5.6;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const r = 1.4;
  const p = new Path2D();
  p.moveTo(-len / 2 + r, -w / 2);
  p.lineTo(len / 2 - r, -w / 2);
  p.quadraticCurveTo(len / 2, -w / 2, len / 2, -w / 2 + r);
  p.lineTo(len / 2, w / 2 - r);
  p.quadraticCurveTo(len / 2, w / 2, len / 2 - r, w / 2);
  p.lineTo(-len / 2 + r, w / 2);
  p.quadraticCurveTo(-len / 2, w / 2, -len / 2, w / 2 - r);
  p.lineTo(-len / 2, -w / 2 + r);
  p.quadraticCurveTo(-len / 2, -w / 2, -len / 2 + r, -w / 2);
  p.closePath();
  // algunos se decoloran (gram variables)
  ctx.fillStyle = rng.next() < 0.15 ? rng.pick(GNC) : rng.pick(GPC);
  ctx.fill(p);
  if (spore) {
    const sx = len / 2 - 6.5;
    ctx.beginPath();
    ctx.ellipse(sx, 0, 4.6, 3.6, 0, 0, TAU);
    ctx.fillStyle = "#f4e2e8";
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(60,30,100,0.75)";
    ctx.stroke();
  }
  ctx.restore();
}

/* -------------------------------------------------------------- hongos */

function yeastCell(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number, col: string) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, a, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(30,10,60,0.6)";
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.25, y - ry * 0.25, rx * 0.4, ry * 0.35, a, 0, TAU);
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  ctx.fill();
}

function pseudohypha(ctx: Ctx, x: number, y: number, a: number, segs: number, rng: Rng, depth = 0) {
  const col = "#4a2a8c";
  let px = x;
  let py = y;
  for (let i = 0; i < segs; i++) {
    const L = 34 + rng.next() * 14;
    const cx = px + (Math.cos(a) * L) / 2;
    const cy = py + (Math.sin(a) * L) / 2;
    yeastCell(ctx, cx, cy, L / 2 + 1, 4.6 + rng.next() * 0.8, a, col);
    px += Math.cos(a) * L;
    py += Math.sin(a) * L;
    // blastoconidias en las constricciones
    if (rng.next() < 0.35) {
      for (let k = 0; k < 2 + rng.int(3); k++) {
        const b = a + (rng.next() > 0.5 ? 1 : -1) * rand(rng, 0.9, 2.2);
        yeastCell(ctx, px + Math.cos(b) * 8, py + Math.sin(b) * 8, 5.5, 4.2, b, col);
      }
    }
    if (depth < 2 && rng.next() < 0.18) pseudohypha(ctx, px, py, a + (rng.next() > 0.5 ? 1 : -1) * rand(rng, 0.6, 1.1), 2 + rng.int(3), rng, depth + 1);
    a += (rng.next() - 0.5) * 0.35;
  }
}

function crypto(ctx: Ctx, x: number, y: number, rc: number, cap: number, rng: Rng) {
  const cells: [number, number, number, number][] = [[x, y, rc, cap]];
  if (rng.next() < 0.35) {
    const a = rng.next() * TAU;
    const rb = rc * rand(rng, 0.45, 0.65);
    cells.push([x + Math.cos(a) * (rc + rb * 0.9), y + Math.sin(a) * (rc + rb * 0.9), rb, cap * 0.7]);
  }
  for (const [cx, cy, r, c] of cells) {
    const R = r + c;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, "rgba(232,228,214,1)");
    g.addColorStop(0.86, "rgba(214,208,192,0.97)");
    g.addColorStop(1, "rgba(214,208,192,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fill();
  }
  for (const [cx, cy, r] of cells) {
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
    g.addColorStop(0, "rgba(222,212,186,0.95)");
    g.addColorStop(1, "rgba(178,164,134,0.95)");
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    granules(ctx, cx, cy, r * 0.8, Math.round(r * 1.5), 0.9, "rgba(110,95,70,0.4)", rng);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "rgba(255,252,240,0.5)";
    ctx.stroke();
    ctx.restore();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(70,58,42,0.9)";
    ctx.stroke();
  }
}

interface Hypha {
  pts: [number, number][];
  w: number;
}

function growHypha(x: number, y: number, a: number, len: number, w: number, rng: Rng, depth: number, out: Hypha[]) {
  const pts: [number, number][] = [[x, y]];
  let s = 0;
  let next = 60 + rng.next() * 80;
  while (s < len) {
    a += (rng.next() - 0.5) * 0.08;
    x += Math.cos(a) * 6;
    y += Math.sin(a) * 6;
    s += 6;
    pts.push([x, y]);
    if (s >= next && depth < 4) {
      const side = rng.next() > 0.5 ? 1 : -1;
      // ramificación dicotómica en ángulo agudo (~45°)
      growHypha(x, y, a + side * 0.62, (len - s) * rand(rng, 0.6, 0.95) + 60, w * 0.95, rng, depth + 1, out);
      a -= side * 0.17;
      next += 80 + rng.next() * 90;
    }
  }
  out.push({ pts, w });
}

function strokePts(ctx: Ctx, pts: [number, number][]) {
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
}

function drawHyphae(ctx: Ctx, hs: Hypha[], rng: Rng) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const h of hs) {
    ctx.lineWidth = h.w;
    ctx.strokeStyle = "rgba(52,86,162,0.88)";
    strokePts(ctx, h.pts);
  }
  for (const h of hs) {
    ctx.lineWidth = h.w - 3.4;
    ctx.strokeStyle = "rgba(168,192,234,0.95)";
    strokePts(ctx, h.pts);
    ctx.lineWidth = h.w * 0.3;
    ctx.strokeStyle = "rgba(222,232,250,0.5)";
    strokePts(ctx, h.pts);
  }
  // septos transversales regulares
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(48,80,155,0.85)";
  for (const h of hs) {
    let acc = 20 + rng.next() * 20;
    for (let i = 1; i < h.pts.length; i++) {
      acc += 6;
      if (acc < 44 + rng.next() * 10) continue;
      acc = 0;
      const [x0, y0] = h.pts[i - 1];
      const [x1, y1] = h.pts[i];
      const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2;
      const r = h.w / 2 - 1.6;
      ctx.beginPath();
      ctx.moveTo(x1 - Math.cos(a) * r, y1 - Math.sin(a) * r);
      ctx.lineTo(x1 + Math.cos(a) * r, y1 + Math.sin(a) * r);
      ctx.stroke();
    }
    for (let i = 0; i < h.pts.length; i += 2) {
      const [px, py] = h.pts[i];
      if (rng.next() < 0.5) continue;
      ctx.beginPath();
      ctx.arc(px + rand(rng, -3, 3), py + rand(rng, -3, 3), 0.8 + rng.next(), 0, TAU);
      ctx.fillStyle = "rgba(60,90,170,0.35)";
      ctx.fill();
    }
  }
}

/* ---------------------------------------------------------- muestras */

export const MICROBIOLOGIA: Specimen[] = [
  {
    id: "estafilococos",
    name: "Cocos gram positivos en racimos (Staphylococcus)",
    area: "microbiologia",
    careers: MB_WIDE,
    level: 1,
    stain: "Gram",
    hint: "Cocos violeta intenso agrupados en racimos irregulares, como uvas.",
    explanation: "Staphylococcus: cocos gram positivos que se dividen en varios planos y forman racimos. S. aureus causa abscesos, infecciones de piel, heridas y bacteriemia; se diferencia del estreptococo por la prueba de catalasa.",
    slideTint: "#c98aa6",
    minMag: 100,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 6);
      scatterOut(rng, 26, 120, (x, y) => gramNeutrophil(ctx, x, y, rng));
      scatterOut(rng, 260, 40, (x, y) => staphCluster(ctx, x, y, 4 + rng.int(22), rng));
      scatterOut(rng, 300, 40, (x, y) => coccus(ctx, x, y, 2.3, rng.pick(GPC)));
      staphCluster(ctx, C, C, 34, rng);
      staphCluster(ctx, C + 40, C - 26, 14, rng);
      staphCluster(ctx, C - 36, C + 30, 18, rng);
    }
  },
  {
    id: "estreptococos",
    name: "Cocos gram positivos en cadenas (Streptococcus)",
    area: "microbiologia",
    careers: [...MB_WIDE, "odontologia"],
    level: 1,
    stain: "Gram",
    hint: "Cocos violeta dispuestos en cadenas o pares, alineados en una sola dirección.",
    explanation: "Streptococcus: cocos gram positivos que se dividen en un solo plano y forman cadenas. S. pyogenes causa faringitis e infecciones de piel; los estreptococos del grupo viridans forman parte de la flora oral y se asocian a caries y endocarditis.",
    slideTint: "#c98aa6",
    minMag: 100,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 6);
      scatterOut(rng, 18, 120, (x, y) => gramNeutrophil(ctx, x, y, rng));
      scatterOut(rng, 280, 50, (x, y) => strepChain(ctx, x, y, 4 + rng.int(18), rng));
      strepChain(ctx, C - 40, C - 6, 20, rng);
      strepChain(ctx, C + 6, C + 18, 14, rng);
      strepChain(ctx, C - 10, C - 34, 12, rng);
    }
  },
  {
    id: "neumococo",
    name: "Diplococos gram positivos lanceolados (S. pneumoniae)",
    area: "microbiologia",
    careers: MB_WIDE,
    level: 2,
    stain: "Gram",
    hint: "Pares de cocos violeta alargados en punta de lanza, rodeados de un halo claro (cápsula), entre neutrófilos.",
    explanation: "Streptococcus pneumoniae en esputo: diplococos gram positivos lanceolados con cápsula. Es la principal causa de neumonía adquirida en la comunidad, otitis media y meningitis bacteriana del adulto.",
    slideTint: "#c88aa8",
    minMag: 100,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 14, "#f3e0e6");
      scatterOut(rng, 3, 350, (x, y) => gramEpithelial(ctx, x, y, 70 + rng.next() * 30, rng));
      scatterOut(rng, 90, 90, (x, y) => gramNeutrophil(ctx, x, y, rng));
      scatterOut(rng, 520, 40, (x, y) => lancetDiplo(ctx, x, y, rng.next() * TAU, rng.pick(GPC)));
      gramNeutrophil(ctx, C + 70, C + 40, rng);
      for (let i = 0; i < 9; i++) lancetDiplo(ctx, C + rand(rng, -40, 40), C + rand(rng, -40, 40), rng.next() * TAU, rng.pick(GPC));
    }
  },
  {
    id: "neisseria",
    name: "Diplococos gram negativos intracelulares (N. gonorrhoeae)",
    area: "microbiologia",
    careers: MB_CORE,
    level: 2,
    stain: "Gram",
    hint: "Pares de cocos rosados en forma de riñón, con las caras cóncavas enfrentadas, dentro del citoplasma de neutrófilos.",
    explanation: "Neisseria gonorrhoeae: diplococos gram negativos reniformes intracelulares en secreción uretral. En el varón sintomático este hallazgo es diagnóstico presuntivo de gonorrea.",
    slideTint: "#d08ea8",
    minMag: 100,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 8);
      scatterOut(rng, 3, 350, (x, y) => gramEpithelial(ctx, x, y, 70 + rng.next() * 30, rng));
      const infect = (x: number, y: number, n: number) => {
        gramNeutrophil(ctx, x, y, rng, 30);
        for (let i = 0; i < n; i++) {
          const a = rng.next() * TAU;
          const d = Math.sqrt(rng.next()) * 22;
          beanDiplo(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, rng.next() * TAU, rng.pick(GNC));
        }
      };
      scatterOut(rng, 110, 90, (x, y) => (rng.next() < 0.35 ? infect(x, y, 4 + rng.int(14)) : gramNeutrophil(ctx, x, y, rng, 30)));
      scatterOut(rng, 120, 60, (x, y) => beanDiplo(ctx, x, y, rng.next() * TAU, rng.pick(GNC)));
      infect(C, C, 16);
      infect(C + 72, C - 30, 7);
    }
  },
  {
    id: "bacilos-gram-negativos",
    name: "Bacilos gram negativos (enterobacterias)",
    area: "microbiologia",
    careers: MB_WIDE,
    level: 1,
    stain: "Gram",
    hint: "Bastoncitos cortos rosado-rojos de extremos redondeados, sueltos o en pares.",
    explanation: "Bacilos gram negativos como Escherichia coli y Klebsiella: principal causa de infección urinaria, además de infecciones intraabdominales, neumonía intrahospitalaria y sepsis.",
    slideTint: "#d18ea6",
    minMag: 100,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 5);
      scatterOut(rng, 24, 120, (x, y) => gramNeutrophil(ctx, x, y, rng));
      const place = (x: number, y: number) => {
        const a = rng.next() * TAU;
        const len = 9 + rng.next() * 5;
        const col = rng.pick(GNC);
        rod(ctx, x, y, a, len, 4.4, col);
        if (rng.next() < 0.25) rod(ctx, x + Math.cos(a) * (len + 1), y + Math.sin(a) * (len + 1), a + rand(rng, -0.2, 0.2), len, 4.4, col);
      };
      scatterOut(rng, 2600, 30, place);
      for (let i = 0; i < 70; i++) place(C + rand(rng, -55, 55), C + rand(rng, -55, 55));
    }
  },
  {
    id: "clostridium",
    name: "Bacilos gram positivos esporulados (Clostridium)",
    area: "microbiologia",
    careers: MB_CORE,
    level: 3,
    stain: "Gram",
    hint: "Bacilos violeta grandes de extremos rectos, con esporas ovales claras que no se tiñen.",
    explanation: "Clostridium: bacilos gram positivos anaerobios formadores de esporas. Causan gangrena gaseosa (C. perfringens), tétanos (C. tetani), botulismo y colitis asociada a antibióticos (C. difficile).",
    slideTint: "#c48aa8",
    minMag: 100,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 5, "#f4e4e8");
      scatterOut(rng, 6, 150, (x, y) => gramNeutrophil(ctx, x, y, rng));
      scatterOut(rng, 650, 50, (x, y) => boxcar(ctx, x, y, rng.next() * TAU, 20 + rng.next() * 16, rng, rng.next() < 0.45));
      // esporas libres
      scatterOut(rng, 160, 50, (x, y) => {
        ctx.beginPath();
        ctx.ellipse(x, y, 4.4, 3.2, rng.next() * TAU, 0, TAU);
        ctx.fillStyle = "rgba(246,232,238,0.9)";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(80,40,110,0.7)";
        ctx.stroke();
      });
      boxcar(ctx, C, C, rand(rng, -0.5, 0.5), 32, rng, true);
      boxcar(ctx, C + 22, C - 20, rng.next() * TAU, 28, rng, true);
      boxcar(ctx, C - 26, C + 16, rng.next() * TAU, 26, rng, false);
    }
  },
  {
    id: "baar",
    name: "Bacilos ácido-alcohol resistentes (M. tuberculosis)",
    area: "microbiologia",
    careers: MB_WIDE,
    level: 2,
    stain: "Ziehl-Neelsen",
    hint: "Bacilos finos, algo curvos y arrosariados, rojo-fucsia sobre fondo azul.",
    explanation: "BAAR: Mycobacterium tuberculosis retiene la fucsina por los ácidos micólicos de su pared. La baciloscopía de esputo es la prueba básica para el diagnóstico y seguimiento de la tuberculosis pulmonar.",
    slideTint: "#8fb0d6",
    minMag: 100,
    draw: (ctx, rng) => {
      ctx.fillStyle = "#dde7f1";
      ctx.fillRect(0, 0, FIELD, FIELD);
      patches(ctx, rng, 30, "rgba(110,150,205,0.12)", "rgba(245,248,252,0.3)");
      strands(ctx, rng, 12, "rgba(120,160,210,0.12)", "rgba(70,110,180,0.22)");
      specks(ctx, rng, 1500, "60,95,165");
      // células con contracoloración azul de metileno
      scatterOut(rng, 70, 120, (x, y) => {
        blob(ctx, x, y, 26, rng, 0.08, 14);
        ctx.fillStyle = "rgba(170,196,232,0.55)";
        ctx.fill();
        for (let i = 0; i < 3; i++) {
          blob(ctx, x + rand(rng, -11, 11), y + rand(rng, -11, 11), 6.5, rng, 0.2, 9);
          ctx.fillStyle = "rgba(52,86,160,0.82)";
          ctx.fill();
        }
      });
      const afb = (x: number, y: number, a: number) => {
        const len = 10 + rng.next() * 8;
        const bend = (rng.next() - 0.5) * 0.06;
        const pts: [number, number][] = [];
        let px = x - (Math.cos(a) * len) / 2;
        let py = y - (Math.sin(a) * len) / 2;
        let aa = a;
        for (let s = 0; s <= len; s += 1.6) {
          pts.push([px, py]);
          aa += bend;
          px += Math.cos(aa) * 1.6;
          py += Math.sin(aa) * 1.6;
        }
        ctx.lineCap = "round";
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = "rgba(214,60,112,0.35)";
        strokePts(ctx, pts);
        const col = rng.next() > 0.5 ? "#c81e5a" : "#d63a6e";
        ctx.fillStyle = col;
        pts.forEach(([bx, by]) => {
          if (rng.next() < 0.2) return;
          ctx.beginPath();
          ctx.arc(bx, by, 1.05, 0, TAU);
          ctx.fill();
        });
      };
      scatterOut(rng, 80, 60, (x, y) => {
        const a = rng.next() * TAU;
        afb(x, y, a);
        if (rng.next() < 0.3) afb(x + Math.cos(a) * 9, y + Math.sin(a) * 9, a + rand(rng, 0.4, 0.9));
      });
      for (let i = 0; i < 8; i++) afb(C + rand(rng, -30, 30), C + rand(rng, -30, 30), rng.next() * TAU);
    }
  },
  {
    id: "cryptococcus",
    name: "Cryptococcus neoformans",
    area: "microbiologia",
    careers: MB_CORE,
    level: 3,
    stain: "Tinta china",
    hint: "Levaduras redondas rodeadas de un amplio halo claro (cápsula) sobre fondo negro.",
    explanation: "Cryptococcus neoformans: levadura con cápsula de polisacárido que excluye la tinta china. Su hallazgo en líquido cefalorraquídeo sugiere meningitis criptocócica, típica de pacientes con VIH avanzado.",
    slideTint: "#2a2520",
    minMag: 40,
    draw: (ctx, rng) => {
      ctx.fillStyle = "#17140f";
      ctx.fillRect(0, 0, FIELD, FIELD);
      patches(ctx, rng, 25, "rgba(80,70,55,0.25)", "rgba(5,4,3,0.4)");
      for (let i = 0; i < 7000; i++) {
        ctx.fillStyle = rng.next() > 0.5 ? `rgba(90,80,64,${0.2 + rng.next() * 0.3})` : `rgba(0,0,0,${0.3 + rng.next() * 0.4})`;
        ctx.beginPath();
        ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.5 + rng.next() * 1.3, 0, TAU);
        ctx.fill();
      }
      // linfocitos/hematíes sin cápsula como referencia
      scatterOut(rng, 14, 150, (x, y) => {
        ctx.beginPath();
        ctx.arc(x, y, 14 + rng.next() * 6, 0, TAU);
        ctx.fillStyle = "rgba(190,180,160,0.85)";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(60,50,38,0.9)";
        ctx.stroke();
      });
      scatterOut(rng, 40, 130, (x, y) => crypto(ctx, x, y, 10 + rng.next() * 10, 14 + rng.next() * 20, rng));
      crypto(ctx, C, C, 20, 34, rng);
      crypto(ctx, C + 85, C - 40, 13, 22, rng);
    }
  },
  {
    id: "candida-pseudohifas",
    name: "Candida: levaduras y pseudohifas",
    area: "microbiologia",
    careers: [...MB_WIDE, "odontologia"],
    level: 2,
    stain: "Gram",
    hint: "Levaduras ovales violeta con gemación y cadenas de células alargadas con constricciones (pseudohifas).",
    explanation: "Candida albicans: levaduras gram positivas que forman pseudohifas cuando invaden tejido. Se observa en candidiasis vulvovaginal, oral (muguet) y cutánea, sobre todo en inmunosuprimidos o tras antibióticos.",
    slideTint: "#c48aaa",
    minMag: 40,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 6);
      scatterOut(rng, 9, 330, (x, y) => gramEpithelial(ctx, x, y, 80 + rng.next() * 30, rng));
      scatterOut(rng, 14, 120, (x, y) => gramNeutrophil(ctx, x, y, rng));
      scatterOut(rng, 500, 60, (x, y) => rod(ctx, x, y, rng.next() * TAU, 14 + rng.next() * 10, 4.2, rng.pick(GPC)));
      scatterOut(rng, 10, 200, (x, y) => pseudohypha(ctx, x, y, rng.next() * TAU, 3 + rng.int(5), rng));
      scatterOut(rng, 140, 100, (x, y) => {
        const a = rng.next() * TAU;
        yeastCell(ctx, x, y, 6.5, 4.8, a, "#4a2a8c");
        if (rng.next() < 0.4) yeastCell(ctx, x + Math.cos(a) * 9.5, y + Math.sin(a) * 9.5, 3.8, 3, a, "#4a2a8c");
      });
      const a = rng.next() * TAU;
      pseudohypha(ctx, C - Math.cos(a) * 130, C - Math.sin(a) * 130, a, 7, rng);
      for (let i = 0; i < 6; i++) yeastCell(ctx, C + rand(rng, -45, 45), C + rand(rng, -45, 45), 6.5, 4.8, rng.next() * TAU, "#4a2a8c");
    }
  },
  {
    id: "placa-bacteriana",
    name: "Placa bacteriana dental (flora mixta)",
    area: "microbiologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "biologia", "odontologia"],
    level: 2,
    stain: "Gram",
    hint: "Masa densa de flora mixta: cocos en cadena y racimo, bacilos, formas fusiformes rosadas y espiroquetas.",
    explanation: "Placa dental: biopelícula de estreptococos (S. mutans), Actinomyces, fusobacterias y espiroquetas en una matriz extracelular. Su acumulación causa caries y enfermedad periodontal.",
    slideTint: "#b98aae",
    minMag: 100,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 4);
      scatterOut(rng, 5, 380, (x, y) => gramEpithelial(ctx, x, y, 80 + rng.next() * 30, rng));
      const organism = (x: number, y: number) => {
        const v = rng.next();
        const a = rng.next() * TAU;
        if (v < 0.3) strepChain(ctx, x, y, 3 + rng.int(9), rng);
        else if (v < 0.42) staphCluster(ctx, x, y, 3 + rng.int(8), rng);
        else if (v < 0.62) rod(ctx, x, y, a, 10 + rng.next() * 12, 4, rng.pick(GPC));
        else if (v < 0.82) fusiform(ctx, x, y, a, 26 + rng.next() * 22, rng.pick(GNC));
        else if (v < 0.92) wavy(ctx, x, y, a, 30 + rng.next() * 30, 2, 4 + rng.int(4), 1.1, "rgba(180,60,100,0.75)");
        else coccus(ctx, x, y, 2.2, rng.pick(GNC));
      };
      scatterOut(rng, 900, 200, organism);
      // biopelícula central
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      blob(ctx, C, C, 170, rng, 0.2, 12);
      const g = ctx.createRadialGradient(C, C, 0, C, C, 180);
      g.addColorStop(0, "rgba(200,150,200,0.55)");
      g.addColorStop(1, "rgba(220,170,200,0.15)");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
      for (let i = 0; i < 1400; i++) {
        const a = rng.next() * TAU;
        const d = Math.sqrt(rng.next()) * 170;
        organism(C + Math.cos(a) * d, C + Math.sin(a) * d);
      }
    }
  },
  {
    id: "actinomyces",
    name: "Gránulo de Actinomyces",
    area: "microbiologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "biologia", "medicina", "odontologia"],
    level: 3,
    stain: "Gram",
    hint: "Gránulo denso violeta del que irradian filamentos gram positivos finos y ramificados, rodeado de neutrófilos.",
    explanation: "Actinomyces israelii: bacilos gram positivos filamentosos y ramificados que forman 'gránulos de azufre' en el pus. Causa actinomicosis cervicofacial, a menudo tras extracciones dentales o mala higiene oral.",
    slideTint: "#b68aae",
    minMag: 40,
    draw: (ctx, rng) => {
      gramBg(ctx, rng, 6);
      scatterOut(rng, 60, 300, (x, y) => gramNeutrophil(ctx, x, y, rng));
      for (let i = 0; i < 140; i++) {
        const a = rng.next() * TAU;
        const d = 215 + rng.next() * 180;
        gramNeutrophil(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, rng);
      }
      // núcleo del gránulo
      ctx.save();
      ctx.globalCompositeOperation = "multiply";
      blob(ctx, C, C, 130, rng, 0.14, 14);
      const g = ctx.createRadialGradient(C, C, 0, C, C, 140);
      g.addColorStop(0, "rgba(70,40,130,0.95)");
      g.addColorStop(0.7, "rgba(95,60,155,0.85)");
      g.addColorStop(1, "rgba(130,95,180,0.5)");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
      ctx.lineCap = "round";
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(40,18,90,0.6)";
      for (let i = 0; i < 900; i++) {
        const a = rng.next() * TAU;
        const d = Math.sqrt(rng.next()) * 125;
        const x = C + Math.cos(a) * d;
        const y = C + Math.sin(a) * d;
        const b = rng.next() * TAU;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(b) * 8, y + Math.sin(b) * 8);
        ctx.stroke();
      }
      // filamentos radiados y ramificados
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "rgba(60,30,120,0.85)";
      const filament = (x: number, y: number, a: number, len: number, depth: number) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < len; s += 4) {
          a += (rng.next() - 0.5) * 0.3;
          x += Math.cos(a) * 4;
          y += Math.sin(a) * 4;
          ctx.lineTo(x, y);
          if (depth < 2 && rng.next() < 0.06) {
            ctx.stroke();
            filament(x, y, a + (rng.next() > 0.5 ? 1 : -1) * rand(rng, 0.5, 1.4), (len - s) * 0.5 + 8, depth + 1);
            ctx.beginPath();
            ctx.moveTo(x, y);
          }
        }
        ctx.stroke();
      };
      for (let i = 0; i < 520; i++) {
        const a = rng.next() * TAU;
        const rs = 100 + rng.next() * 30;
        filament(C + Math.cos(a) * rs, C + Math.sin(a) * rs, a + rand(rng, -0.3, 0.3), 40 + rng.next() * 80, 0);
      }
    }
  },
  {
    id: "aspergillus",
    name: "Hifas septadas de Aspergillus",
    area: "microbiologia",
    careers: MB_CORE,
    level: 3,
    stain: "KOH / azul de lactofenol",
    hint: "Hifas de grosor uniforme, paredes paralelas, septos regulares y ramificación dicotómica en ángulo agudo (~45°).",
    explanation: "Aspergillus: hongo filamentoso con hifas hialinas septadas que se ramifican en ángulo agudo. Causa aspergilosis pulmonar invasiva en neutropénicos, aspergiloma y aspergilosis broncopulmonar alérgica.",
    slideTint: "#a9bfdc",
    minMag: 40,
    draw: (ctx, rng) => {
      ctx.fillStyle = "#e9eef4";
      ctx.fillRect(0, 0, FIELD, FIELD);
      patches(ctx, rng, 25, "rgba(150,175,215,0.12)", "rgba(250,252,255,0.3)");
      specks(ctx, rng, 1200, "70,100,160");
      // restos celulares aclarados por KOH
      scatterOut(rng, 8, 320, (x, y) => {
        blob(ctx, x, y, 70 + rng.next() * 40, rng, 0.25, 8);
        ctx.fillStyle = "rgba(200,212,232,0.35)";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(120,140,180,0.35)";
        ctx.stroke();
      });
      const hs: Hypha[] = [];
      scatterOut(rng, 6, 500, (x, y) => growHypha(x, y, rng.next() * TAU, 300 + rng.next() * 300, 15, rng, 1, hs));
      const a0 = rng.next() * TAU;
      for (let k = 0; k < 3; k++) {
        const a = a0 + (k * TAU) / 3 + rand(rng, -0.3, 0.3);
        growHypha(C - Math.cos(a) * 300, C - Math.sin(a) * 300, a + rand(rng, -0.1, 0.1), 560, 16, rng, k === 0 ? 0 : 2, hs);
      }
      drawHyphae(ctx, hs, rng);
    }
  }
];
