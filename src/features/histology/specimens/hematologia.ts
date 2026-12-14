import type { Rng } from "@/core/rng";
import type { Specimen } from "./types";
import {
  FIELD, C, TAU, blob, radial, smearBackground, rbc, scatterRbc, platelet, sprinklePlatelets, neutrophil, eosinophil, basophil,
  lymphocyte, monocyte, sickle, center, nucleusFill, granules, chromatin, cytoplasm, RBC_TONES
} from "./primitives";
import type { RbcOpts } from "./primitives";

/* ------------------------------------------------- utilidades locales */

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
type Stops = [number, string][];

const near = (x: number, y: number, r: number) => ({ x, y, r });
const avoidOf = (pts: Pt[], r: number) => pts.map(([x, y]) => near(x, y, r));

/** Puntos aleatorios separados entre sí (incluye los fijos al inicio) */
function spots(rng: Rng, n: number, minD = 44, fixed: Pt[] = [[C, C]], margin = 20): Pt[] {
  const out: Pt[] = [...fixed];
  let tries = 0;
  while (out.length < n + fixed.length && tries < n * 40) {
    tries++;
    const x = margin + rng.next() * (FIELD - margin * 2);
    const y = margin + rng.next() * (FIELD - margin * 2);
    if (out.some(([px, py]) => Math.hypot(px - x, py - y) < minD)) continue;
    out.push([x, y]);
  }
  return out;
}

/** Siembra genérica: dibuja cada célula con un callback */
function scatterWith(rng: Rng, count: number, avoid: { x: number; y: number; r: number }[], minD: number, draw: (x: number, y: number) => void) {
  const placed: Pt[] = [];
  let tries = 0;
  while (placed.length < count && tries < count * 8) {
    tries++;
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (avoid.some((a) => Math.hypot(a.x - x, a.y - y) < a.r)) continue;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < minD)) continue;
    placed.push([x, y]);
    draw(x, y);
  }
  return placed;
}

/** Gradiente de eritrocito equivalente al de rbc() */
function rbcStops(edge: string, pallor: number): Stops {
  const s: Stops = pallor > 0
    ? [[0, "#f8e8e6"], [pallor * 0.7, "#f4d9d8"], [Math.min(0.86, pallor + 0.28), edge]]
    : [[0, edge], [0.7, edge]];
  return [...s, [0.93, "#cc7482"], [1, "#d98f99"]];
}

/** Rellena una silueta arbitraria como un eritrocito (multiply + halo refringente) */
function paintCell(ctx: Ctx, trace: () => void, x: number, y: number, r: number, stops: Stops, halo = 0.28) {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  trace();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = "rgba(150,55,75,0.3)";
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.strokeStyle = `rgba(255,255,255,${halo})`;
  ctx.lineWidth = 0.9;
  trace();
  ctx.stroke();
  ctx.restore();
}

const tone = (rng: Rng) => RBC_TONES[rng.int(RBC_TONES.length)];

/** Eritrocito deformado (ovalado / lápiz) reutilizando rbc() con escala */
function warpedRbc(ctx: Ctx, x: number, y: number, rng: Rng, sx: number, sy: number, o: RbcOpts = {}, angle = rng.next() * TAU) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(sx, sy);
  rbc(ctx, 0, 0, rng, o);
  ctx.restore();
}

/** Contorno polar con espículas gaussianas */
function spikyTrace(ctx: Ctx, x: number, y: number, R: number, spikes: { a: number; len: number; w: number }[], wob = 0) {
  const N = 180;
  const ph = wob * 7;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * TAU;
    let r = R * (1 + wob * Math.sin(th * 3 + ph));
    for (const s of spikes) {
      let d = Math.abs(th - s.a) % TAU;
      if (d > Math.PI) d = TAU - d;
      r += s.len * Math.exp(-(d * d) / (2 * s.w * s.w));
    }
    const px = x + Math.cos(th) * r;
    const py = y + Math.sin(th) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/* ------------------------------------------------- morfología eritrocitaria */

function codocyte(ctx: Ctx, x: number, y: number, rng: Rng, r = 17.5) {
  const rr = r * (0.94 + rng.next() * 0.12);
  const e = tone(rng);
  const dot = 0.18 + rng.next() * 0.06;
  paintCell(ctx, () => blob(ctx, x, y, rr, rng, 0.035, 18), x + (rng.next() - 0.5) * 1.5, y + (rng.next() - 0.5) * 1.5, rr, [
    [0, "#cf7986"], [dot, "#d4838f"], [dot + 0.1, "#f2dad9"], [0.52, "#f6e2e0"], [0.68, e], [0.93, "#cc7482"], [1, "#d98f99"]
  ]);
}

function schistocyte(ctx: Ctx, x: number, y: number, rng: Rng, kind = rng.int(4)) {
  const r = 13 + rng.next() * 4;
  const stops: Stops = [[0, "#d27886"], [0.75, "#c9697b"], [0.95, "#bf5d71"], [1, "#cf7c8b"]];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng.next() * TAU);
  let trace: () => void;
  if (kind === 0) {
    // célula en casco: cúpula con corte recto/cóncavo y dos cuernos
    trace = () => {
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI + 0.12, -0.12);
      ctx.lineTo(r * 0.98, r * 0.5);
      ctx.quadraticCurveTo(0, r * 0.02, -r * 0.98, r * 0.5);
      ctx.closePath();
    };
  } else if (kind === 1) {
    // fragmento triangular
    const s = r * 0.85;
    const p = [0, 1, 2].map((i) => {
      const a = (i / 3) * TAU + (rng.next() - 0.5) * 0.5;
      return [Math.cos(a) * s * (0.8 + rng.next() * 0.4), Math.sin(a) * s * (0.8 + rng.next() * 0.4)];
    });
    trace = () => {
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i <= 3; i++) {
        const a = p[(i - 1) % 3];
        const b = p[i % 3];
        ctx.quadraticCurveTo((a[0] + b[0]) * 0.32, (a[1] + b[1]) * 0.32, b[0], b[1]);
      }
      ctx.closePath();
    };
  } else if (kind === 2) {
    // queratocito: dos cuernos con muesca
    trace = () => {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, -Math.PI * 0.38, Math.PI * 1.38);
      ctx.lineTo(-r * 0.5, -r * 1.25);
      ctx.quadraticCurveTo(0, -r * 0.35, r * 0.5, -r * 1.25);
      ctx.closePath();
    };
  } else {
    // microfragmento irregular
    const rs = r * 0.55;
    const offs = Array.from({ length: 7 }, () => 0.7 + rng.next() * 0.6);
    trace = () => {
      ctx.beginPath();
      offs.forEach((o, i) => {
        const a = (i / offs.length) * TAU;
        const px = Math.cos(a) * rs * o;
        const py = Math.sin(a) * rs * o;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
    };
  }
  paintCell(ctx, trace, 0, 0, r, stops);
  ctx.restore();
}

function dacrocyte(ctx: Ctx, x: number, y: number, rng: Rng, angle = rng.next() * TAU) {
  const r = 15 + rng.next() * 2.5;
  const tail = 14 + rng.next() * 14;
  const bend = (rng.next() - 0.5) * 10;
  const phi = 0.85;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const trace = () => {
    ctx.beginPath();
    ctx.arc(0, 0, r, -(Math.PI - phi), Math.PI - phi);
    ctx.quadraticCurveTo(-r * 1.05 - tail * 0.3, r * 0.3 + bend * 0.4, -r - tail, bend);
    ctx.quadraticCurveTo(-r * 1.05 - tail * 0.3, -r * 0.3 + bend * 0.4, -r * Math.cos(phi), -r * Math.sin(phi));
    ctx.closePath();
  };
  paintCell(ctx, trace, 0, 0, r, rbcStops(tone(rng), 0.38));
  ctx.restore();
}

function acanthocyte(ctx: Ctx, x: number, y: number, rng: Rng) {
  const R = 12.5 + rng.next() * 2;
  const n = 3 + rng.int(6);
  const spikes = Array.from({ length: n }, () => ({ a: rng.next() * TAU, len: 2.5 + rng.next() * 3.5, w: 0.05 + rng.next() * 0.04 }));
  paintCell(ctx, () => spikyTrace(ctx, x, y, R, spikes, 0.04), x, y, R + 2, [[0, "#d07a88"], [0.75, "#c86a7c"], [0.92, "#bf5f73"], [1, "#cc7a89"]]);
}

function echinocyte(ctx: Ctx, x: number, y: number, rng: Rng) {
  const R = 15 + rng.next() * 2;
  const n = 14 + rng.int(10);
  const off = rng.next() * TAU;
  const spikes = Array.from({ length: n }, (_, i) => ({ a: off + (i / n) * TAU + (rng.next() - 0.5) * 0.08, len: 2.6 + rng.next() * 0.9, w: 0.085 }));
  paintCell(ctx, () => spikyTrace(ctx, x, y, R, spikes), x, y, R + 1.5, rbcStops(tone(rng), 0.34));
}

function polychromatophil(ctx: Ctx, x: number, y: number, rng: Rng) {
  const r = 19.5 + rng.next() * 2.5;
  paintCell(ctx, () => blob(ctx, x, y, r, rng, 0.03, 18), x, y, r, [
    [0, "#d6c4d4"], [0.2, "#ccb6cc"], [0.6, "#bfa4c0"], [0.92, "#ab8bb0"], [1, "#bca0bf"]
  ]);
}

function stippled(ctx: Ctx, x: number, y: number, rng: Rng) {
  const r = 17;
  rbc(ctx, x, y, rng, { r, pallor: 0.3, tone: rng.next() > 0.5 ? "#c9a0b3" : tone(rng) });
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.88, 0, TAU);
  ctx.clip();
  granules(ctx, x, y, r * 0.88, 45 + rng.int(35), 0.75, "rgba(45,30,115,0.78)", rng);
  granules(ctx, x, y, r * 0.8, 10, 1.15, "rgba(45,30,115,0.6)", rng);
  ctx.restore();
}

function howellJolly(ctx: Ctx, x: number, y: number, rng: Rng) {
  rbc(ctx, x, y, rng);
  const a = rng.next() * TAU;
  const d = 5 + rng.next() * 6;
  const hx = x + Math.cos(a) * d;
  const hy = y + Math.sin(a) * d;
  const hr = 2.1 + rng.next() * 0.8;
  ctx.fillStyle = radial(ctx, hx, hy, hr, [[0, "#5a2f96"], [0.7, "#3b1a72"], [1, "#2a0f58"]]);
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, TAU);
  ctx.fill();
}

function nrbc(ctx: Ctx, x: number, y: number, rng: Rng) {
  const r = 20 + rng.next() * 2;
  paintCell(ctx, () => blob(ctx, x, y, r, rng, 0.04, 16), x, y, r, [
    [0, "#d8aab6"], [0.8, "#cc9aab"], [0.94, "#b98299"], [1, "#c895a8"]
  ]);
  const a = rng.next() * TAU;
  const nx = x + Math.cos(a) * 4;
  const ny = y + Math.sin(a) * 4;
  const nr = 9 + rng.next() * 1.5;
  blob(ctx, nx, ny, nr, rng, 0.06, 12);
  ctx.fillStyle = radial(ctx, nx, ny, nr, [[0, "#4a2585"], [0.7, "#341766"], [1, "#240c50"]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.5;
  granules(ctx, nx, ny, nr, 22, 1.6, "#160636", rng);
  ctx.globalAlpha = 0.2;
  granules(ctx, nx, ny, nr * 0.8, 10, 1.2, "#9b7fcf", rng);
  ctx.restore();
}

/* ------------------------------------------------- serie blanca */

function blast(ctx: Ctx, x: number, y: number, rng: Rng, kind: "mielo" | "linfo", auer = false) {
  const mielo = kind === "mielo";
  const r = mielo ? 36 + rng.next() * 5 : 23 + rng.next() * 4;
  cytoplasm(ctx, x, y, r, rng, mielo ? "#9bb2de" : "#9ab8e6", mielo ? "#6c8bcb" : "#6f95d4");
  const auerA = rng.next() * TAU;
  const shift = mielo ? 6 : 1.5;
  const nx = x - Math.cos(auerA) * shift;
  const ny = y - Math.sin(auerA) * shift;
  const nr = r * (mielo ? 0.74 : 0.86);
  blob(ctx, nx, ny, nr, rng, mielo ? 0.05 : 0.04, 16);
  ctx.fillStyle = radial(ctx, nx, ny, nr, mielo
    ? [[0, "#9c84c8"], [0.7, "#8168b6"], [1, "#674c9c"]]
    : [[0, "#7a5cb4"], [0.7, "#62449e"], [1, "#4c3088"]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // cromatina fina, laxa (blastos)
  ctx.globalAlpha = mielo ? 0.22 : 0.3;
  granules(ctx, nx, ny, nr, mielo ? 320 : 200, 0.85, "#2a1460", rng);
  ctx.globalAlpha = 0.14;
  granules(ctx, nx, ny, nr, mielo ? 140 : 70, 0.8, "#ffffff", rng);
  // nucléolos
  const nn = mielo ? 2 + rng.int(2) : rng.int(2);
  for (let i = 0; i < nn; i++) {
    const a = rng.next() * TAU;
    const d = rng.next() * nr * 0.5;
    const px = nx + Math.cos(a) * d;
    const py = ny + Math.sin(a) * d;
    const pr = mielo ? 3.8 + rng.next() * 1.8 : 2.6 + rng.next();
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.82, rng.next() * TAU, 0, TAU);
    ctx.fillStyle = "rgba(172,186,228,0.9)";
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(60,40,130,0.55)";
    ctx.stroke();
  }
  ctx.restore();
  if (mielo && auer) {
    // bastón de Auer: inclusión fina, rojiza, en forma de aguja en el citoplasma
    const d = nr + (r - nr) * 0.55 - shift * 0.2;
    const ax = x + Math.cos(auerA) * (d - 2);
    const ay = y + Math.sin(auerA) * (d - 2);
    const t = auerA + Math.PI / 2 + (rng.next() - 0.5) * 0.4;
    const len = 9 + rng.next() * 3;
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(190,60,110,0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax - Math.cos(t) * len, ay - Math.sin(t) * len);
    ctx.lineTo(ax + Math.cos(t) * len, ay + Math.sin(t) * len);
    ctx.stroke();
    ctx.strokeStyle = "#9c1d4a";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
}

/** Neutrófilo con núcleo de 6 lóbulos (megaloblastosis) */
function hypersegNeutrophil(ctx: Ctx, x: number, y: number, rng: Rng) {
  cytoplasm(ctx, x, y, 34, rng, "#ecdbe8", "#d8c0d8");
  ctx.save();
  ctx.globalAlpha = 0.35;
  granules(ctx, x, y, 30, 150, 0.9, "#b58bb8", rng);
  ctx.restore();
  const lobes = 6 + rng.int(2);
  const pts: Pt[] = [];
  for (let i = 0; i < lobes; i++) {
    const a = -2.8 + (i / (lobes - 1)) * 5.0 + (rng.next() - 0.5) * 0.2;
    const d = i % 2 ? 13 : 19;
    pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
  }
  ctx.strokeStyle = "#3d2275";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  pts.forEach(([px, py]) => {
    blob(ctx, px, py, 6.2 + rng.next() * 1.2, rng, 0.2, 10);
    ctx.fillStyle = nucleusFill(ctx, px, py, 8);
    ctx.fill();
    chromatin(ctx, px, py, 5, rng, 9);
  });
}

/** Neutrófilo en banda: núcleo en "C" o "U" de grosor uniforme, sin segmentar */
function bandNeutrophil(ctx: Ctx, x: number, y: number, rng: Rng) {
  cytoplasm(ctx, x, y, 30, rng, "#ecdbe8", "#d8c0d8");
  ctx.save();
  ctx.globalAlpha = 0.35;
  granules(ctx, x, y, 26, 120, 0.9, "#b58bb8", rng);
  ctx.restore();
  const rot = rng.next() * TAU;
  const span = 2.1 + rng.next() * 0.5;
  const pts: Pt[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = rot - span + (i / 24) * span * 2;
    const rr = 13 + Math.sin((i / 24) * Math.PI) * 1.5;
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  const path = () => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  path();
  ctx.strokeStyle = "#33196a";
  ctx.lineWidth = 10.5;
  ctx.stroke();
  path();
  ctx.strokeStyle = "rgba(92,60,158,0.7)";
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.restore();
  pts.forEach(([px, py], i) => {
    if (i % 2) chromatin(ctx, px, py, 4.2, rng, 6);
  });
}

function toxicNeutrophil(ctx: Ctx, x: number, y: number, rng: Rng, dohle = true) {
  neutrophil(ctx, x, y, rng);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 28, 0, TAU);
  ctx.clip();
  // granulación tóxica: gránulos gruesos azul-negruzcos
  ctx.globalAlpha = 0.85;
  granules(ctx, x, y, 27, 170, 1.15, "rgba(52,20,88,0.75)", rng);
  ctx.globalAlpha = 1;
  // vacuolas
  ctx.fillStyle = "rgba(255,250,255,0.55)";
  for (let i = 0; i < 4; i++) {
    const a = rng.next() * TAU;
    const d = 18 + rng.next() * 7;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.6 + rng.next() * 1.4, 0, TAU);
    ctx.fill();
  }
  if (dohle) {
    // cuerpos de Döhle: zonas celestes irregulares en la periferia
    const nd = 1 + rng.int(2);
    for (let i = 0; i < nd; i++) {
      const a = rng.next() * TAU;
      const px = x + Math.cos(a) * 23;
      const py = y + Math.sin(a) * 23;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a + Math.PI / 2);
      ctx.scale(1.6, 0.85);
      blob(ctx, 0, 0, 3.6, rng, 0.2, 9);
      ctx.restore();
      ctx.fillStyle = "rgba(108,150,214,0.62)";
      ctx.fill();
    }
  }
  ctx.restore();
}

function plasmaCell(ctx: Ctx, x: number, y: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng.next() * TAU);
  ctx.beginPath();
  ctx.ellipse(0, 0, 31, 22, 0, 0, TAU);
  ctx.fillStyle = radial(ctx, 0, 0, 31, [[0, "#6a86c8"], [0.75, "#5774bb"], [1, "#4664ad"]]);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(50,60,130,0.45)";
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.12;
  granules(ctx, 0, 0, 30, 90, 1.5, "#ffffff", rng);
  granules(ctx, 0, 0, 30, 60, 1.2, "#20306e", rng);
  ctx.restore();
  // halo perinuclear (zona de Golgi)
  const hof = ctx.createRadialGradient(-2, 0, 0, -2, 0, 11);
  hof.addColorStop(0, "rgba(232,236,248,0.85)");
  hof.addColorStop(0.6, "rgba(214,222,244,0.55)");
  hof.addColorStop(1, "rgba(200,210,240,0)");
  ctx.fillStyle = hof;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 9, 12, 0, 0, TAU);
  ctx.fill();
  // núcleo excéntrico con cromatina en rueda de carreta
  const nx = 15;
  const nr = 12.5;
  ctx.beginPath();
  ctx.arc(nx, 0, nr, 0, TAU);
  ctx.fillStyle = radial(ctx, nx, 0, nr, [[0, "#7d63b4"], [0.8, "#664a9e"], [1, "#4b3184"]]);
  ctx.fill();
  ctx.fillStyle = "rgba(34,14,74,0.85)";
  const k = 8;
  for (let i = 0; i < k; i++) {
    const a = (i / k) * TAU + rng.next() * 0.25;
    blob(ctx, nx + Math.cos(a) * nr * 0.68, Math.sin(a) * nr * 0.68, 2.6 + rng.next() * 0.8, rng, 0.25, 8);
    ctx.fill();
  }
  blob(ctx, nx, 0, 2.8, rng, 0.25, 8);
  ctx.fill();
  ctx.restore();
}

/** Sombra de Gumprecht: núcleo aplastado durante el extendido */
function smudgeCell(ctx: Ctx, x: number, y: number, rng: Rng) {
  const r = 22 + rng.next() * 12;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  blob(ctx, x, y, r, rng, 0.3, 12);
  ctx.fillStyle = radial(ctx, x, y, r, [[0, "rgba(132,100,186,0.6)"], [0.65, "rgba(158,134,204,0.42)"], [1, "rgba(186,170,220,0.12)"]]);
  ctx.fill();
  ctx.clip();
  ctx.lineCap = "round";
  for (let i = 0; i < 34; i++) {
    const a = rng.next() * TAU;
    const d0 = rng.next() * r * 0.3;
    const d1 = r * (0.5 + rng.next() * 0.6);
    ctx.strokeStyle = `rgba(78,48,140,${0.12 + rng.next() * 0.2})`;
    ctx.lineWidth = 0.5 + rng.next() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * d0, y + Math.sin(a) * d0);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.2) * d1 * 0.6, y + Math.sin(a + 0.2) * d1 * 0.6, x + Math.cos(a) * d1, y + Math.sin(a) * d1);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.35;
  granules(ctx, x, y, r * 0.6, 40, 1.3, "#3a1d70", rng);
  ctx.restore();
}

function giantPlatelet(ctx: Ctx, x: number, y: number, rng: Rng, r = 13 + rng.next() * 4) {
  ctx.save();
  blob(ctx, x, y, r, rng, 0.16, 12);
  ctx.fillStyle = radial(ctx, x, y, r, [[0, "rgba(176,140,210,0.62)"], [0.7, "rgba(186,160,218,0.5)"], [1, "rgba(196,176,226,0.35)"]]);
  ctx.fill();
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = "rgba(110,80,160,0.35)";
  ctx.stroke();
  // granulómero central
  granules(ctx, x, y, r * 0.55, Math.round(r * 3.2), 1.05, "rgba(88,46,150,0.85)", rng);
  granules(ctx, x, y, r * 0.7, Math.round(r * 1.2), 0.8, "rgba(88,46,150,0.5)", rng);
  ctx.restore();
}

function plateletClump(ctx: Ctx, x: number, y: number, rng: Rng, n = 16, spread = 28) {
  blob(ctx, x, y, spread * 0.85, rng, 0.35, 10);
  ctx.fillStyle = "rgba(170,140,205,0.28)";
  ctx.fill();
  for (let i = 0; i < n; i++) {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * spread * 0.8;
    platelet(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, rng, 1 + rng.next() * 0.4);
  }
}

/** Pila de monedas: eritrocitos superpuestos en fila */
function rouleauChain(ctx: Ctx, x: number, y: number, angle: number, n: number, rng: Rng) {
  const pts: Pt[] = [];
  const bendRate = (rng.next() - 0.5) * 0.08;
  let a = angle;
  let px = x - Math.cos(angle) * n * 6;
  let py = y - Math.sin(angle) * n * 6;
  for (let i = 0; i < n; i++) {
    pts.push([px, py]);
    const step = 13 + rng.next() * 3;
    a += bendRate;
    px += Math.cos(a) * step + (rng.next() - 0.5) * 2;
    py += Math.sin(a) * step + (rng.next() - 0.5) * 2;
  }
  pts.forEach(([cx, cy]) => rbc(ctx, cx, cy, rng, { pallor: 0.38, tone: "#e39a9b" }));
  return pts;
}


export const HEMATOLOGIA: Specimen[] = [
  {
    id: "eritrocito",
    name: "Eritrocitos normales",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia", "nutricion", "terapia-fisica", "odontologia"],
    level: 1,
    stain: "Wright",
    hint: "Discos bicóncavos con palidez central y sin núcleo.",
    explanation: "Frotis con eritrocitos normocíticos y normocrómicos: palidez central de aprox. un tercio del diámetro y sin núcleo.",
    slideTint: "#d46a7e",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 1050);
      sprinklePlatelets(ctx, rng, 30);
    }
  },
  {
    id: "plaqueta",
    name: "Plaquetas",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia"],
    level: 1,
    stain: "Wright",
    hint: "Fragmentos pequeños, violáceos y granulares, sin núcleo.",
    explanation: "Las plaquetas son fragmentos de megacariocito de 2–3 µm con granulación azurófila; aquí aparecen agrupadas.",
    slideTint: "#b57ab8",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 900, center(45));
      for (let i = 0; i < 16; i++) platelet(ctx, C + (rng.next() - 0.5) * 60, C + (rng.next() - 0.5) * 60, rng, 1.2);
      sprinklePlatelets(ctx, rng, 160);
    }
  },
  {
    id: "neutrofilo",
    name: "Neutrófilo segmentado",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia", "terapia-fisica", "odontologia"],
    level: 1,
    stain: "Wright",
    hint: "Núcleo de 3 a 5 lóbulos unidos por filamentos; citoplasma rosado.",
    explanation: "Neutrófilo: núcleo segmentado en 3–5 lóbulos y gránulos finos neutros. Es el leucocito más abundante (50–70 %).",
    slideTint: "#c97b92",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 950, center(42));
      sprinklePlatelets(ctx, rng);
      neutrophil(ctx, C, C, rng);
    }
  },
  {
    id: "eosinofilo",
    name: "Eosinófilo",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "Núcleo bilobulado y abundantes gránulos grandes naranja-rojizos.",
    explanation: "Eosinófilo: núcleo bilobulado en 'anteojos' y gránulos eosinófilos gruesos. Aumenta en alergias y parasitosis.",
    slideTint: "#d98c6e",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 950, center(42));
      sprinklePlatelets(ctx, rng);
      eosinophil(ctx, C, C, rng);
    }
  },
  {
    id: "basofilo",
    name: "Basófilo",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "Gránulos azul oscuro muy densos que tapan el núcleo.",
    explanation: "Basófilo: gránulos basófilos grandes (histamina, heparina) que ocultan el núcleo. Es el leucocito menos frecuente (<1 %).",
    slideTint: "#7a6bb8",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 950, center(38));
      sprinklePlatelets(ctx, rng);
      basophil(ctx, C, C, rng);
    }
  },
  {
    id: "linfocito",
    name: "Linfocito",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia", "odontologia"],
    level: 1,
    stain: "Wright",
    hint: "Núcleo redondo y denso que ocupa casi toda la célula; borde fino de citoplasma azul.",
    explanation: "Linfocito pequeño: núcleo redondo con cromatina condensada y escaso citoplasma celeste. Tamaño similar o algo mayor que un eritrocito.",
    slideTint: "#8f8fc9",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 950, center(32));
      sprinklePlatelets(ctx, rng);
      lymphocyte(ctx, C, C, rng);
    }
  },
  {
    id: "monocito",
    name: "Monocito",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "La célula más grande: núcleo en herradura y citoplasma gris azulado con vacuolas.",
    explanation: "Monocito: el leucocito más grande, núcleo arriñonado de cromatina laxa y citoplasma gris azulado 'en vidrio esmerilado' con vacuolas.",
    slideTint: "#9a9cc4",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 950, center(52));
      sprinklePlatelets(ctx, rng);
      monocyte(ctx, C, C, rng);
    }
  },
  {
    id: "linfocito-atipico",
    name: "Linfocito atípico (reactivo)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "Linfocito grande con citoplasma azul abundante que 'abraza' a los eritrocitos.",
    explanation: "Linfocito reactivo, típico de la mononucleosis infecciosa (virus de Epstein-Barr): más grande y con citoplasma basófilo abundante.",
    slideTint: "#7f9fd0",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 950, center(44));
      sprinklePlatelets(ctx, rng);
      lymphocyte(ctx, C, C, rng, true);
    }
  },
  {
    id: "drepanocito",
    name: "Drepanocitos",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos alargados en forma de hoz o media luna.",
    explanation: "Drepanocitos (células falciformes) por hemoglobina S: típicos de la anemia drepanocítica; obstruyen la microcirculación.",
    slideTint: "#c45a6c",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const sick: [number, number][] = [];
      for (let i = 0; i < 70; i++) sick.push([rng.next() * FIELD, rng.next() * FIELD]);
      sick.push([C, C], [C + 40, C - 30], [C - 45, C + 25]);
      scatterRbc(ctx, rng, 750, sick.map(([x, y]) => ({ x, y, r: 30 })));
      sick.forEach(([x, y]) => sickle(ctx, x, y, rng));
    }
  },
  {
    id: "esferocito",
    name: "Esferocitos",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "farmacia", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos pequeños, densos y SIN palidez central.",
    explanation: "Esferocitos: pierden la forma bicóncava, se ven pequeños e hipercrómicos sin palidez central. Esferocitosis hereditaria o anemia hemolítica autoinmune.",
    slideTint: "#b8475c",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const sph: { x: number; y: number; r: number }[] = [{ x: C, y: C, r: 24 }];
      for (let i = 0; i < 260; i++) sph.push({ x: rng.next() * FIELD, y: rng.next() * FIELD, r: 22 });
      scatterRbc(ctx, rng, 700, sph);
      sph.forEach((s) => rbc(ctx, s.x, s.y, rng, { r: 12.5, pallor: 0, tone: "#c34a61" }));
    }
  },
  {
    id: "codocito",
    name: "Codocitos (células en diana)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos con un punto central de hemoglobina rodeado por un anillo pálido, como una diana.",
    explanation: "Codocitos: exceso de membrana respecto a la hemoglobina. Se observan en talasemias, hemoglobinopatías (HbC), hepatopatía obstructiva y tras esplenectomía.",
    slideTint: "#d27c8a",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t = spots(rng, 110, 44, [[C, C], [C + 120, C - 70], [C - 150, C + 90], [C + 40, C + 160]]);
      scatterRbc(ctx, rng, 820, avoidOf(t, 32));
      sprinklePlatelets(ctx, rng, 40);
      t.forEach(([x, y]) => codocyte(ctx, x, y, rng));
    }
  },
  {
    id: "esquistocito",
    name: "Esquistocitos",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "obstetricia", "enfermeria"],
    level: 2,
    stain: "Wright",
    hint: "Fragmentos de eritrocito con bordes rectos y puntas: cascos, triángulos y microfragmentos.",
    explanation: "Esquistocitos: fragmentación mecánica de eritrocitos en la anemia hemolítica microangiopática (CID, PTT, SHU, síndrome HELLP) o por prótesis valvulares. Su hallazgo es una urgencia.",
    slideTint: "#c45b6e",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t = spots(rng, 90, 40, [[C, C], [C - 110, C - 60], [C + 130, C + 40], [C - 30, C + 140]]);
      scatterRbc(ctx, rng, 860, avoidOf(t, 28));
      sprinklePlatelets(ctx, rng, 14);
      t.forEach(([x, y], i) => schistocyte(ctx, x, y, rng, i === 0 ? 0 : undefined));
    }
  },
  {
    id: "eliptocito",
    name: "Eliptocitos / ovalocitos",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "biologia"],
    level: 1,
    stain: "Wright",
    hint: "Eritrocitos ovalados o elípticos con los extremos redondeados.",
    explanation: "Eliptocitos: predominan (>25 %) en la eliptocitosis hereditaria por defectos del citoesqueleto (espectrina, proteína 4.1); en menor número aparecen en ferropenia y talasemia.",
    slideTint: "#d58a95",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      sprinklePlatelets(ctx, rng, 40);
      warpedRbc(ctx, C, C, rng, 1.3, 0.62, { pallor: 0.35 }, 0.3);
      scatterWith(rng, 950, center(30), 24, (x, y) => {
        const el = rng.next() < 0.6;
        const k = el ? 0.55 + rng.next() * 0.25 : 1;
        warpedRbc(ctx, x, y, rng, el ? 1.25 : 1, k, { pallor: el ? 0.3 : 0.45 });
      });
    }
  },
  {
    id: "dacriocito",
    name: "Dacriocitos (células en lágrima)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos en forma de gota o lágrima, con una sola cola.",
    explanation: "Dacriocitos: se deforman al atravesar una médula fibrosada; son característicos de la mielofibrosis primaria y de la infiltración medular (mieloptisis).",
    slideTint: "#d28592",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t = spots(rng, 55, 60, [[C, C], [C + 140, C - 90], [C - 120, C + 110]]);
      scatterRbc(ctx, rng, 860, avoidOf(t, 38));
      sprinklePlatelets(ctx, rng, 45);
      t.forEach(([x, y], i) => dacrocyte(ctx, x, y, rng, i === 0 ? -0.4 : undefined));
    }
  },
  {
    id: "acantocito",
    name: "Acantocitos",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "nutricion"],
    level: 3,
    stain: "Wright",
    hint: "Eritrocitos densos, sin palidez central, con pocas espículas irregulares de distinta longitud.",
    explanation: "Acantocitos: alteración de los lípidos de membrana; se observan en hepatopatía grave (anemia de células en espuela), abetalipoproteinemia y tras esplenectomía. No confundir con equinocitos.",
    slideTint: "#c76377",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t = spots(rng, 85, 42, [[C, C], [C + 70, C - 40], [C - 60, C + 55]]);
      scatterRbc(ctx, rng, 860, avoidOf(t, 28));
      sprinklePlatelets(ctx, rng, 50);
      t.forEach(([x, y]) => acanthocyte(ctx, x, y, rng));
    }
  },
  {
    id: "equinocito",
    name: "Equinocitos (eritrocitos crenados)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "biologia"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos de tamaño normal con muchas espículas cortas, regulares y distribuidas uniformemente.",
    explanation: "Equinocitos: 10–30 proyecciones cortas y regulares. Con frecuencia son un artefacto (secado lento, muestra almacenada), pero también aparecen en uremia, deficiencia de piruvato quinasa y tras transfusión.",
    slideTint: "#d17f8c",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t = spots(rng, 260, 38, [[C, C], [C + 60, C - 50], [C - 70, C + 30]]);
      scatterRbc(ctx, rng, 650, avoidOf(t, 30));
      sprinklePlatelets(ctx, rng, 45);
      t.forEach(([x, y]) => echinocyte(ctx, x, y, rng));
    }
  },
  {
    id: "rouleaux",
    name: "Formación en pila de monedas (rouleaux)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "terapia-fisica"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos apilados en filas, como monedas, sobre un fondo azulado.",
    explanation: "Rouleaux: el aumento de proteínas plasmáticas (paraproteína en mieloma múltiple, fibrinógeno, globulinas) reduce la repulsión entre eritrocitos. Se asocia a VSG elevada y fondo basófilo del frotis.",
    slideTint: "#b97a95",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng, "#ebe4f0", "rgba(140,130,200,0.07)");
      const chains: { x: number; y: number; a: number; n: number }[] = [{ x: C, y: C, a: 0.2, n: 11 }];
      spots(rng, 85, 120, [[C, C]]).slice(1).forEach(([x, y]) => chains.push({ x, y, a: rng.next() * TAU, n: 4 + rng.int(9) }));
      const avoid = chains.map((c) => near(c.x, c.y, c.n * 6 + 14));
      scatterRbc(ctx, rng, 260, avoid, { pallor: 0.3 });
      sprinklePlatelets(ctx, rng, 40);
      chains.slice(1).forEach((c) => rouleauChain(ctx, c.x, c.y, c.a, c.n, rng));
      rouleauChain(ctx, C, C, 0.2, 11, rng);
    }
  },
  {
    id: "hipocromia",
    name: "Anemia ferropénica (microcitosis e hipocromía)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "obstetricia", "farmacia", "nutricion"],
    level: 1,
    stain: "Wright",
    hint: "Eritrocitos pequeños con palidez central muy amplia (solo un anillo fino rosado); algunos alargados en lápiz.",
    explanation: "Anemia ferropénica: microcitos hipocrómicos (VCM y HCM bajos), anisocitosis y eliptocitos en lápiz. Es la anemia más frecuente, especialmente en gestantes y niños.",
    slideTint: "#e3a7ad",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const pencils = spots(rng, 40, 60, [[C + 55, C - 30], [C - 70, C + 45]]);
      const hypo = (x: number, y: number) => rbc(ctx, x, y, rng, { r: 11 + rng.next() * 3.5, pallor: 0.66 + rng.next() * 0.1, tone: rng.next() > 0.5 ? "#dc9ca3" : "#d9939d" });
      scatterWith(rng, 1000, [...center(22), ...avoidOf(pencils, 30)], 20, hypo);
      sprinklePlatelets(ctx, rng, 110);
      pencils.forEach(([x, y]) => warpedRbc(ctx, x, y, rng, 1.6, 0.5, { r: 13, pallor: 0.4, tone: "#d68e99" }));
      rbc(ctx, C, C, rng, { r: 12.5, pallor: 0.74, tone: "#d9939d" });
    }
  },
  {
    id: "macrocitos",
    name: "Anemia megaloblástica (macroovalocitos y neutrófilo hipersegmentado)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "obstetricia", "farmacia", "nutricion"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos grandes y ovalados sin palidez amplia, y un neutrófilo con 6 o más lóbulos.",
    explanation: "Anemia megaloblástica por déficit de vitamina B12 o ácido fólico: macroovalocitos (VCM >100 fL) y neutrófilos hipersegmentados (≥6 lóbulos), un signo precoz. Importante en gestantes y en tratamiento con metotrexato.",
    slideTint: "#d07c8b",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const tear = spots(rng, 8, 120, [], 60);
      scatterWith(rng, 620, [...center(46), ...avoidOf(tear, 40)], 32, (x, y) => {
        const ov = rng.next() < 0.7;
        warpedRbc(ctx, x, y, rng, ov ? 1.18 : 1, ov ? 0.86 : 1, { r: 19.5 + rng.next() * 2, pallor: 0.22, tone: rng.next() > 0.5 ? "#d9838e" : "#d47c89" });
      });
      tear.forEach(([x, y]) => dacrocyte(ctx, x, y, rng));
      sprinklePlatelets(ctx, rng, 35);
      hypersegNeutrophil(ctx, C, C, rng);
    }
  },
  {
    id: "policromatofilia",
    name: "Policromatofilia",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos más grandes, de tono gris azulado y sin palidez central marcada.",
    explanation: "Los policromatófilos son reticulocitos que aún conservan ARN ribosomal. Su aumento indica respuesta medular regenerativa (hemólisis, hemorragia aguda o tratamiento de una anemia carencial).",
    slideTint: "#b994b4",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t = spots(rng, 60, 60, [[C, C], [C - 110, C + 70], [C + 120, C - 40]]);
      scatterRbc(ctx, rng, 880, avoidOf(t, 34));
      sprinklePlatelets(ctx, rng, 50);
      t.forEach(([x, y]) => polychromatophil(ctx, x, y, rng));
    }
  },
  {
    id: "punteado-basofilo",
    name: "Punteado basófilo",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "farmacia"],
    level: 2,
    stain: "Wright",
    hint: "Eritrocitos con numerosos puntitos azul oscuro distribuidos por toda la célula.",
    explanation: "Punteado basófilo: agregados de ribosomas por alteración de la síntesis de hemoglobina. El punteado grueso sugiere intoxicación por plomo (inhibe la pirimidina 5'-nucleotidasa) o talasemia.",
    slideTint: "#c4889e",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const t = spots(rng, 30, 70, [[C, C], [C + 70, C + 45], [C - 80, C - 50]]);
      scatterRbc(ctx, rng, 900, avoidOf(t, 30));
      sprinklePlatelets(ctx, rng, 50);
      t.forEach(([x, y]) => stippled(ctx, x, y, rng));
    }
  },
  {
    id: "howell-jolly",
    name: "Cuerpos de Howell-Jolly",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina"],
    level: 2,
    stain: "Wright",
    hint: "Un único punto redondo y morado oscuro, excéntrico, dentro del eritrocito.",
    explanation: "Cuerpos de Howell-Jolly: restos de ADN nuclear que normalmente elimina el bazo. Indican asplenia o hipoesplenia (esplenectomía, drepanocitosis) y también aparecen en anemia megaloblástica.",
    slideTint: "#cf7f90",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const hj = spots(rng, 22, 70, [[C, C], [C - 75, C + 40]]);
      const tg = spots(rng, 25, 50, [], 40).filter(([x, y]) => !hj.some(([a, b]) => Math.hypot(a - x, b - y) < 40));
      scatterRbc(ctx, rng, 880, [...avoidOf(hj, 28), ...avoidOf(tg, 28)]);
      sprinklePlatelets(ctx, rng, 80);
      tg.forEach(([x, y]) => codocyte(ctx, x, y, rng));
      hj.forEach(([x, y]) => howellJolly(ctx, x, y, rng));
    }
  },
  {
    id: "eritroblasto",
    name: "Eritroblasto circulante (eritrocito nucleado)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "obstetricia"],
    level: 2,
    stain: "Wright",
    hint: "Célula del tamaño de un eritrocito, con núcleo redondo muy denso y citoplasma rosado grisáceo.",
    explanation: "Eritroblasto ortocromático en sangre periférica: normal en el recién nacido; en el adulto indica hemólisis grave, hipoxia, mieloptisis o asplenia. Se reporta por cada 100 leucocitos y obliga a corregir el recuento leucocitario.",
    slideTint: "#c88a9f",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const poly = spots(rng, 25, 60, [[C - 260, C + 180]]);
      scatterRbc(ctx, rng, 900, [...center(30), ...avoidOf(poly, 32)]);
      sprinklePlatelets(ctx, rng, 60);
      poly.slice(1).forEach(([x, y]) => polychromatophil(ctx, x, y, rng));
      nrbc(ctx, C - 260, C + 180, rng);
      nrbc(ctx, C, C, rng);
    }
  },
  {
    id: "mieloblasto",
    name: "Mieloblasto con bastón de Auer",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina"],
    level: 3,
    stain: "Wright",
    hint: "Célula grande con núcleo de cromatina fina, nucléolos visibles y una aguja rojiza en el citoplasma.",
    explanation: "Mieloblasto con bastón de Auer (gránulos azurófilos fusionados, mieloperoxidasa positivos): confirma la estirpe mieloide y orienta a leucemia mieloide aguda; si hay muchos en haz sugiere leucemia promielocítica.",
    slideTint: "#8c8fc8",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const b = spots(rng, 9, 240, [[C, C], [C + 190, C - 150]], 80);
      scatterRbc(ctx, rng, 740, avoidOf(b, 46));
      sprinklePlatelets(ctx, rng, 12);
      b.forEach(([x, y], i) => blast(ctx, x, y, rng, "mielo", i === 0 || rng.next() < 0.2));
    }
  },
  {
    id: "linfoblasto",
    name: "Linfoblastos (leucemia linfoblástica aguda)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria"],
    level: 3,
    stain: "Wright",
    hint: "Muchas células pequeñas a medianas, núcleo que ocupa casi toda la célula, cromatina fina y borde mínimo de citoplasma azul.",
    explanation: "Linfoblastos: alta relación núcleo/citoplasma, cromatina homogénea, nucléolos poco evidentes y sin granulación ni bastones de Auer. Predominan en la LLA, la leucemia más frecuente en la infancia.",
    slideTint: "#8196cf",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const b = spots(rng, 22, 120, [[C, C], [C + 75, C - 45], [C - 80, C + 60]], 60);
      scatterRbc(ctx, rng, 720, avoidOf(b, 34));
      sprinklePlatelets(ctx, rng, 10);
      b.forEach(([x, y]) => blast(ctx, x, y, rng, "linfo"));
    }
  },
  {
    id: "cayado",
    name: "Neutrófilo en banda (abastonado)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria"],
    level: 2,
    stain: "Wright",
    hint: "Neutrófilo con núcleo en forma de 'C' o 'U' de grosor uniforme, sin filamentos entre lóbulos.",
    explanation: "Abastonado (cayado): neutrófilo inmaduro con núcleo no segmentado. Su aumento (>5 %, 'desviación a la izquierda') sugiere infección bacteriana aguda o sepsis.",
    slideTint: "#c88aa0",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 940, [...center(42), near(C + 300, C - 220, 42)]);
      sprinklePlatelets(ctx, rng);
      neutrophil(ctx, C + 300, C - 220, rng);
      bandNeutrophil(ctx, C, C, rng);
    }
  },
  {
    id: "granulacion-toxica",
    name: "Granulación tóxica y cuerpos de Döhle",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria"],
    level: 2,
    stain: "Wright",
    hint: "Neutrófilo con gránulos gruesos oscuros, vacuolas y manchas celestes en el borde del citoplasma.",
    explanation: "Cambios tóxicos del neutrófilo (granulación tóxica, cuerpos de Döhle y vacuolización) por maduración acelerada en infecciones graves, sepsis, quemaduras o tratamiento con G-CSF.",
    slideTint: "#a98ab8",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 920, [...center(42), near(C - 280, C + 230, 42), near(C + 330, C + 150, 42)]);
      sprinklePlatelets(ctx, rng);
      toxicNeutrophil(ctx, C - 280, C + 230, rng, false);
      bandNeutrophil(ctx, C + 330, C + 150, rng);
      toxicNeutrophil(ctx, C, C, rng);
    }
  },
  {
    id: "celula-plasmatica",
    name: "Célula plasmática",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "biologia", "odontologia"],
    level: 2,
    stain: "Wright",
    hint: "Célula ovalada de citoplasma azul intenso, núcleo excéntrico en 'rueda de carreta' y halo claro junto al núcleo.",
    explanation: "Célula plasmática: linfocito B terminal productor de inmunoglobulinas; el halo perinuclear corresponde al aparato de Golgi. En sangre periférica sugiere infección viral o mieloma múltiple / leucemia de células plasmáticas.",
    slideTint: "#6f88c4",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      scatterRbc(ctx, rng, 940, [...center(40), near(C + 280, C + 240, 32)]);
      sprinklePlatelets(ctx, rng);
      lymphocyte(ctx, C + 280, C + 240, rng);
      plasmaCell(ctx, C, C, rng);
    }
  },
  {
    id: "sombras-gumprecht",
    name: "Sombras de Gumprecht (leucemia linfocítica crónica)",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina"],
    level: 2,
    stain: "Wright",
    hint: "Manchas violáceas difusas sin citoplasma (células rotas) entre muchos linfocitos pequeños maduros.",
    explanation: "Sombras de Gumprecht: linfocitos frágiles que se rompen al hacer el extendido. Junto a una linfocitosis de linfocitos pequeños maduros son característicos de la leucemia linfocítica crónica (LLC).",
    slideTint: "#9a8cc6",
    minMag: 40,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const l = spots(rng, 34, 90, [[C + 70, C - 30], [C - 55, C + 60], [C - 40, C - 75]], 40);
      const s = spots(rng, 16, 200, [], 60).filter(([x, y]) => !l.some(([a, b]) => Math.hypot(a - x, b - y) < 60));
      scatterRbc(ctx, rng, 850, [...center(40), ...avoidOf(l, 30), ...avoidOf(s, 30)]);
      sprinklePlatelets(ctx, rng, 50);
      s.forEach(([x, y]) => smudgeCell(ctx, x, y, rng));
      smudgeCell(ctx, C, C, rng);
      l.forEach(([x, y]) => lymphocyte(ctx, x, y, rng));
    }
  },
  {
    id: "plaquetas-gigantes",
    name: "Macroplaquetas y agregados plaquetarios",
    area: "hematologia",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina"],
    level: 2,
    stain: "Wright",
    hint: "Plaquetas del tamaño de un eritrocito, con granulación central, y grumos de plaquetas.",
    explanation: "Macroplaquetas: indican recambio plaquetario acelerado (PTI) o trastornos hereditarios (Bernard-Soulier). Los agregados pueden causar pseudotrombocitopenia por EDTA: revisar el frotis antes de reportar un recuento bajo.",
    slideTint: "#a985c0",
    minMag: 100,
    draw: (ctx, rng) => {
      smearBackground(ctx, rng);
      const gp = spots(rng, 18, 120, [[C, C], [C - 60, C + 50]]);
      const clumps = spots(rng, 4, 300, [[C + 110, C - 70]], 100).filter(([x, y]) => !gp.some(([a, b]) => Math.hypot(a - x, b - y) < 60));
      scatterRbc(ctx, rng, 900, [...avoidOf(gp, 26), ...avoidOf(clumps, 36)]);
      sprinklePlatelets(ctx, rng, 40);
      clumps.forEach(([x, y]) => plateletClump(ctx, x, y, rng, 14 + rng.int(10)));
      gp.forEach(([x, y], i) => giantPlatelet(ctx, x, y, rng, i === 0 ? 16 : undefined));
    }
  }
];
