import type { Rng } from "@/core/rng";
import type { CareerId } from "@/core/content/schema";
import type { Specimen } from "./types";
import { FIELD, C, TAU, blob, granules, urineBackground, oxalate, yeast } from "./primitives";

type Ctx = CanvasRenderingContext2D;

const URO_ALL: CareerId[] = ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "obstetricia", "farmacia"];
const URO_RENAL: CareerId[] = ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria"];
const URO_CRYSTAL: CareerId[] = ["laboratorio-clinico", "tecnologia-medica", "medicina", "farmacia"];
const SED = "Sedimento urinario sin tinción";

/* ------------------------------------------------------------ utilidades */

export const rand = (rng: Rng, a: number, b: number) => a + rng.next() * (b - a);

/** Contorno polar r = f(ángulo) */
export function radialPath(x: number, y: number, f: (a: number) => number, n = 72) {
  const p = new Path2D();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const r = f(a);
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) p.moveTo(px, py);
    else p.lineTo(px, py);
  }
  p.closePath();
  return p;
}

/**
 * Borde refringente de campo claro: halo brillante interno + contorno fino oscuro.
 * Usa el Path2D dado (o el path actual del contexto).
 */
export function refract(ctx: Ctx, p: Path2D | null, lw = 1.2, dark = "rgba(70,72,62,0.7)", bright = "rgba(255,255,255,0.55)") {
  ctx.save();
  if (p) ctx.clip(p);
  else ctx.clip();
  ctx.lineWidth = lw * 3.2;
  ctx.strokeStyle = bright;
  if (p) ctx.stroke(p);
  else ctx.stroke();
  ctx.restore();
  ctx.lineWidth = lw;
  ctx.strokeStyle = dark;
  if (p) ctx.stroke(p);
  else ctx.stroke();
}

/** Recorre puntos al azar del campo fuera de un radio central */
export function scatterOut(rng: Rng, n: number, clear: number, fn: (x: number, y: number) => void) {
  let placed = 0;
  let tries = 0;
  while (placed < n && tries < n * 6) {
    tries++;
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    if (Math.hypot(x - C, y - C) < clear) continue;
    fn(x, y);
    placed++;
  }
}

/* -------------------------------------------------------------- fondo */

/** Fondo de sedimento: gris-beige pálido, bajo contraste, moco y detritus finos */
export function sedimentBg(ctx: Ctx, rng: Rng, o: { squames?: number; clear?: number; base?: string } = {}) {
  ctx.fillStyle = o.base ?? "#e8e6dc";
  ctx.fillRect(0, 0, FIELD, FIELD);
  for (let i = 0; i < 30; i++) {
    const x = rng.next() * FIELD;
    const y = rng.next() * FIELD;
    const r = 150 + rng.next() * 350;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng.next() > 0.5 ? "rgba(255,255,250,0.22)" : "rgba(185,180,160,0.10)");
    g.addColorStop(1, "rgba(255,255,250,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // filamentos de moco
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const x0 = rng.next() * FIELD;
    const y0 = rng.next() * FIELD;
    const pts = [x0, y0, x0 + rand(rng, -600, 600), y0 + rand(rng, -600, 600), x0 + rand(rng, -600, 600), y0 + rand(rng, -600, 600), x0 + rand(rng, -900, 900), y0 + rand(rng, -900, 900)];
    const path = new Path2D();
    path.moveTo(pts[0], pts[1]);
    path.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
    ctx.lineWidth = 10 + rng.next() * 26;
    ctx.strokeStyle = "rgba(200,200,186,0.16)";
    ctx.stroke(path);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(125,125,110,0.12)";
    ctx.stroke(path);
  }
  ctx.restore();
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = `rgba(105,100,85,${0.04 + rng.next() * 0.08})`;
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.5 + rng.next() * 1.7, 0, TAU);
    ctx.fill();
  }
  // gránulos refringentes sueltos
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 160; i++) {
    ctx.beginPath();
    ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 1.2 + rng.next() * 1.8, 0, TAU);
    ctx.fillStyle = "rgba(252,252,246,0.5)";
    ctx.fill();
    ctx.strokeStyle = "rgba(90,90,80,0.4)";
    ctx.stroke();
  }
  const n = o.squames ?? 2;
  const clear = (o.clear ?? 320) + 110;
  scatterOut(rng, n, clear, (x, y) => squame(ctx, x, y, 85 + rng.next() * 40, rng));
}

/* ------------------------------------------------------------- células */

export function squame(ctx: Ctx, x: number, y: number, r: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng.next() * TAU);
  const n = 6 + rng.int(3);
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + (rng.next() - 0.5) * 0.5;
    const rr = r * (0.72 + rng.next() * 0.4);
    return [Math.cos(a) * rr, Math.sin(a) * rr * 0.85] as [number, number];
  });
  const p = new Path2D();
  pts.forEach(([px, py], i) => {
    const [qx, qy] = pts[(i + 1) % n];
    if (i === 0) p.moveTo(px, py);
    const k = 1 + (rng.next() - 0.5) * 0.14;
    p.quadraticCurveTo(((px + qx) / 2) * k, ((py + qy) / 2) * k, qx, qy);
  });
  p.closePath();
  ctx.fillStyle = "rgba(228,228,214,0.55)";
  ctx.fill(p);
  ctx.save();
  ctx.clip(p);
  granules(ctx, 0, 0, r, 120, 0.9, "rgba(120,120,100,0.18)", rng);
  // pliegues del borde
  ctx.lineCap = "round";
  for (let i = 0; i < 2 + rng.int(2); i++) {
    const [ax, ay] = pts[rng.int(n)];
    const [bx, by] = pts[rng.int(n)];
    ctx.beginPath();
    ctx.moveTo(ax * 0.95, ay * 0.95);
    ctx.quadraticCurveTo(ax * 0.55 + bx * 0.1, ay * 0.55 + by * 0.1, (ax + bx) * 0.45, (ay + by) * 0.45);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(120,120,100,0.28)";
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,255,250,0.18)";
    ctx.stroke();
  }
  ctx.restore();
  refract(ctx, p, 0.9, "rgba(105,108,92,0.55)", "rgba(255,255,250,0.45)");
  // núcleo pequeño, central y picnótico
  const nx = (rng.next() - 0.5) * r * 0.2;
  const ny = (rng.next() - 0.5) * r * 0.2;
  const np = new Path2D();
  np.ellipse(nx, ny, 7 + rng.next() * 2, 6 + rng.next() * 1.5, rng.next() * TAU, 0, TAU);
  ctx.fillStyle = "rgba(135,132,110,0.55)";
  ctx.fill(np);
  refract(ctx, np, 0.8, "rgba(80,80,65,0.6)", "rgba(255,255,250,0.35)");
  ctx.restore();
}

export type RbcKind = "normal" | "crenado" | "dismorfico" | "fantasma";

/** Eritrocito sin teñir: disco amarillento pálido de doble contorno */
export function urineRbc(ctx: Ctx, x: number, y: number, rng: Rng, kind: RbcKind = "normal", r0 = 16) {
  const r = r0 * (0.92 + rng.next() * 0.14);
  const ph = rng.next() * TAU;
  let f: (a: number) => number;
  if (kind === "crenado") {
    const k = 12 + rng.int(6);
    f = (a) => r * 0.88 * (1 + 0.13 * Math.pow(Math.max(0, Math.cos(k * a + ph)), 6));
  } else if (kind === "dismorfico") {
    const bl = Array.from({ length: 2 + rng.int(3) }, () => [rng.next() * TAU, 0.2 + rng.next() * 0.2, 0.18 + rng.next() * 0.12]);
    f = (a) => {
      let v = r * 0.84;
      for (const [c, h, wd] of bl) {
        let d = Math.abs(a - c);
        d = Math.min(d, TAU - d);
        v += r * h * Math.exp(-(d * d) / (wd * wd * 0.5));
      }
      return v;
    };
  } else f = (a) => r * (1 + 0.02 * Math.sin(3 * a + ph));
  const p = radialPath(x, y, f, kind === "crenado" ? 120 : 64);
  ctx.save();
  if (kind === "fantasma") ctx.globalAlpha = 0.35;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(238,224,192,0.42)");
  g.addColorStop(0.55, "rgba(228,206,160,0.62)");
  g.addColorStop(1, kind === "crenado" ? "rgba(205,170,115,0.85)" : "rgba(214,184,132,0.78)");
  ctx.fillStyle = g;
  ctx.fill(p);
  refract(ctx, p, 1, "rgba(130,95,55,0.7)", "rgba(255,250,232,0.6)");
  if (kind === "normal" || kind === "dismorfico") {
    // biconcavidad (o anillo interno del acantocito)
    ctx.beginPath();
    ctx.arc(x, y, r * 0.5, 0, TAU);
    ctx.lineWidth = kind === "dismorfico" ? 1.2 : 2;
    ctx.strokeStyle = kind === "dismorfico" ? "rgba(140,100,55,0.35)" : "rgba(170,130,80,0.16)";
    ctx.stroke();
  }
  ctx.restore();
}

/** Leucocito sin teñir: redondo, granular, núcleo lobulado tenue */
export function urineWbc(ctx: Ctx, x: number, y: number, rng: Rng, r0 = 23) {
  const r = r0 * (0.9 + rng.next() * 0.2);
  blob(ctx, x, y, r, rng, 0.06, 16);
  const g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
  g.addColorStop(0, "rgba(230,230,220,0.78)");
  g.addColorStop(1, "rgba(194,194,178,0.88)");
  ctx.fillStyle = g;
  ctx.fill();
  refract(ctx, null, 1, "rgba(85,85,70,0.65)", "rgba(255,255,248,0.5)");
  ctx.save();
  ctx.clip();
  granules(ctx, x, y, r * 0.95, 80, 0.9, "rgba(85,85,70,0.38)", rng);
  granules(ctx, x, y, r * 0.95, 30, 1.0, "rgba(255,255,250,0.5)", rng);
  const lobes = 2 + rng.int(3);
  const a0 = rng.next() * TAU;
  for (let i = 0; i < lobes; i++) {
    const a = a0 + i * 1.15;
    const px = x + Math.cos(a) * r * 0.32;
    const py = y + Math.sin(a) * r * 0.32;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 0.25, r * 0.2, a, 0, TAU);
    ctx.fillStyle = "rgba(130,130,110,0.32)";
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "rgba(85,85,70,0.45)";
    ctx.stroke();
  }
  ctx.restore();
}

/** Bacteria sin teñir: bastoncito refringente diminuto */
export function urineBact(ctx: Ctx, x: number, y: number, rng: Rng) {
  const a = rng.next() * TAU;
  const coccus = rng.next() < 0.15;
  const l = coccus ? 0.01 : 3 + rng.next() * 3;
  const dx = Math.cos(a) * l;
  const dy = Math.sin(a) * l;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - dx, y - dy);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = "rgba(70,74,58,0.62)";
  ctx.stroke();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = "rgba(240,240,230,0.45)";
  ctx.stroke();
}

export function tubularCell(ctx: Ctx, x: number, y: number, rng: Rng, r0 = 32) {
  const r = r0 * (0.9 + rng.next() * 0.2);
  blob(ctx, x, y, r, rng, 0.13, 7);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(216,212,192,0.72)");
  g.addColorStop(1, "rgba(192,188,166,0.88)");
  ctx.fillStyle = g;
  ctx.fill();
  refract(ctx, null, 1.1, "rgba(88,88,70,0.65)", "rgba(255,255,245,0.45)");
  ctx.save();
  ctx.clip();
  granules(ctx, x, y, r, 140, 0.9, "rgba(95,92,72,0.35)", rng);
  const a = rng.next() * TAU;
  const nx = x + Math.cos(a) * r * 0.28;
  const ny = y + Math.sin(a) * r * 0.28;
  const np = new Path2D();
  np.ellipse(nx, ny, r * 0.4, r * 0.36, rng.next() * TAU, 0, TAU);
  ctx.fillStyle = "rgba(150,146,120,0.55)";
  ctx.fill(np);
  refract(ctx, np, 1, "rgba(75,72,55,0.65)", "rgba(255,255,245,0.35)");
  granules(ctx, nx, ny, r * 0.3, 18, 0.9, "rgba(70,66,50,0.45)", rng);
  ctx.beginPath();
  ctx.arc(nx + 2, ny - 1, 2.2, 0, TAU);
  ctx.fillStyle = "rgba(70,66,48,0.6)";
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------ cilindros */

export type CastKind = "hialino" | "granuloso" | "hematico" | "leucocitario" | "cereo";

const CAST_STYLE: Record<CastKind, { fill: string; dark: string; bright: string; lw: number }> = {
  hialino: { fill: "rgba(238,240,232,0.30)", dark: "rgba(105,110,95,0.34)", bright: "rgba(255,255,255,0.35)", lw: 1 },
  granuloso: { fill: "rgba(216,212,190,0.55)", dark: "rgba(95,92,72,0.58)", bright: "rgba(255,255,245,0.45)", lw: 1.2 },
  hematico: { fill: "rgba(232,212,172,0.5)", dark: "rgba(120,88,52,0.6)", bright: "rgba(255,248,230,0.45)", lw: 1.2 },
  leucocitario: { fill: "rgba(222,222,208,0.5)", dark: "rgba(98,98,82,0.6)", bright: "rgba(255,255,245,0.45)", lw: 1.2 },
  cereo: { fill: "rgba(228,224,194,0.9)", dark: "rgba(68,68,48,0.88)", bright: "rgba(255,255,236,0.85)", lw: 2 }
};

/** Cilindro urinario: lados paralelos, ligera curvatura, extremos redondeados (o romos en el céreo) */
export function cast(ctx: Ctx, x: number, y: number, ang: number, rng: Rng, kind: CastKind, len = 360, w = 56) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const bend = (rng.next() - 0.5) * w * 0.9;
  const waxy = kind === "cereo";
  const notches = waxy
    ? Array.from({ length: 3 + rng.int(3) }, () => ({ t: 0.12 + rng.next() * 0.76, side: rng.next() > 0.5 ? 1 : -1, d: w * (0.1 + rng.next() * 0.12) }))
    : [];
  const tail = !waxy && rng.next() > 0.5;
  const cy = (t: number) => bend * Math.sin(Math.PI * t);
  const N = 60;
  const top: [number, number][] = [];
  const bot: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const X = -len / 2 + t * len;
    const Y = cy(t);
    const taper = tail ? 1 - 0.3 * Math.max(0, (t - 0.8) / 0.2) : 1;
    const hw = (w / 2) * taper * (1 + (rng.next() - 0.5) * (waxy ? 0.01 : 0.04));
    let ht = hw;
    let hb = hw;
    for (const n of notches) {
      const dt = Math.abs(t - n.t);
      if (dt < 0.02) {
        const dip = n.d * (1 - dt / 0.02);
        if (n.side > 0) ht -= dip;
        else hb -= dip;
      }
    }
    top.push([X, Y - ht]);
    bot.push([X, Y + hb]);
  }
  const p = new Path2D();
  p.moveTo(top[0][0], top[0][1]);
  top.forEach(([px, py]) => p.lineTo(px, py));
  const hwN = (bot[N][1] - top[N][1]) / 2;
  if (waxy) {
    // extremo roto, romo e irregular
    p.lineTo(len / 2 + rand(rng, 1, 6), top[N][1] + hwN * 0.6);
    p.lineTo(len / 2 - rand(rng, 0, 5), top[N][1] + hwN * 1.1);
    p.lineTo(len / 2 + rand(rng, 0, 4), bot[N][1] - hwN * 0.4);
  } else p.arc(len / 2, cy(1), hwN, -Math.PI / 2, Math.PI / 2);
  for (let i = N; i >= 0; i--) p.lineTo(bot[i][0], bot[i][1]);
  const hw0 = (bot[0][1] - top[0][1]) / 2;
  if (waxy) {
    p.lineTo(-len / 2 - rand(rng, 0, 4), bot[0][1] - hw0 * 0.5);
    p.lineTo(-len / 2 + rand(rng, 1, 5), top[0][1] + hw0 * 0.9);
  } else p.arc(-len / 2, cy(0), hw0, Math.PI / 2, Math.PI * 1.5);
  p.closePath();

  const st = CAST_STYLE[kind];
  if (waxy) {
    const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
    g.addColorStop(0, "rgba(222,218,186,0.92)");
    g.addColorStop(0.45, "rgba(240,236,210,0.88)");
    g.addColorStop(1, "rgba(214,210,178,0.92)");
    ctx.fillStyle = g;
  } else ctx.fillStyle = st.fill;
  ctx.fill(p);

  ctx.save();
  ctx.clip(p);
  const inside = (pad = 0.85) => {
    const t = rng.next();
    return [-len / 2 + t * len, cy(t) + (rng.next() - 0.5) * w * pad] as [number, number];
  };
  if (kind === "hialino") {
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(150,155,138,0.14)";
    for (let k = 0; k < 3; k++) {
      const off = (rng.next() - 0.5) * w * 0.6;
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const t = i / 30;
        const X = -len / 2 + t * len;
        if (i === 0) ctx.moveTo(X, cy(t) + off);
        else ctx.lineTo(X, cy(t) + off + Math.sin(t * 9 + k) * 1.5);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const [gx, gy] = inside();
      ctx.beginPath();
      ctx.arc(gx, gy, 1 + rng.next() * 1.5, 0, TAU);
      ctx.fillStyle = "rgba(110,110,92,0.3)";
      ctx.fill();
    }
  } else if (kind === "granuloso") {
    for (let i = 0; i < Math.round(len * 1.8); i++) {
      const [gx, gy] = inside(0.9);
      ctx.beginPath();
      ctx.arc(gx, gy, 0.6 + rng.next() * 1.0, 0, TAU);
      ctx.fillStyle = `rgba(80,75,55,${0.3 + rng.next() * 0.25})`;
      ctx.fill();
    }
    for (let i = 0; i < Math.round(len * 0.25); i++) {
      const [gx, gy] = inside(0.8);
      ctx.beginPath();
      ctx.arc(gx, gy, 1.8 + rng.next() * 1.6, 0, TAU);
      ctx.fillStyle = "rgba(70,64,44,0.5)";
      ctx.fill();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = "rgba(255,255,240,0.35)";
      ctx.stroke();
    }
  } else if (kind === "hematico") {
    for (let X = -len / 2 + 6; X < len / 2; X += 15 + rng.next() * 6) {
      const t = (X + len / 2) / len;
      const rows = w > 50 ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const Y = cy(t) + (r - (rows - 1) / 2) * (w / rows) + (rng.next() - 0.5) * 6;
        urineRbc(ctx, X + (rng.next() - 0.5) * 6, Y, rng, rng.next() < 0.2 ? "crenado" : "normal", 12);
      }
    }
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "rgba(226,168,100,0.38)";
    ctx.fill(p);
  } else if (kind === "leucocitario") {
    for (let X = -len / 2 + 10; X < len / 2; X += 28 + rng.next() * 8) {
      const t = (X + len / 2) / len;
      for (let r = 0; r < 2; r++) {
        const Y = cy(t) + (r - 0.5) * (w / 2) + (rng.next() - 0.5) * 6;
        urineWbc(ctx, X + (rng.next() - 0.5) * 8, Y, rng, 16);
      }
    }
    for (let i = 0; i < len; i++) {
      const [gx, gy] = inside();
      ctx.beginPath();
      ctx.arc(gx, gy, 0.6 + rng.next() * 0.8, 0, TAU);
      ctx.fillStyle = "rgba(85,85,70,0.3)";
      ctx.fill();
    }
  } else {
    // céreo: grietas transversales cortas
    ctx.lineCap = "round";
    for (const n of notches) {
      const X = -len / 2 + n.t * len;
      const Yedge = cy(n.t) - (n.side * w) / 2;
      ctx.beginPath();
      ctx.moveTo(X, Yedge + n.side * n.d);
      ctx.lineTo(X + rand(rng, -6, 6), Yedge + n.side * (n.d + w * rand(rng, 0.2, 0.45)));
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "rgba(80,78,55,0.55)";
      ctx.stroke();
    }
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(255,255,240,0.22)";
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const X = -len / 2 + t * len;
      if (i === 0) ctx.moveTo(X, cy(t) - w * 0.18);
      else ctx.lineTo(X, cy(t) - w * 0.18);
    }
    ctx.stroke();
  }
  ctx.restore();
  refract(ctx, p, st.lw, st.dark, st.bright);
  ctx.restore();
}

/* ------------------------------------------------------------ cristales */

/** Ácido úrico: rombos o "limones" amarillo-ámbar */
export function uricAcid(ctx: Ctx, x: number, y: number, s: number, rng: Rng, ang = rng.next() * TAU) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const l = s;
  const h = s * (0.42 + rng.next() * 0.2);
  const p = new Path2D();
  if (rng.next() > 0.5) {
    p.moveTo(-l, 0);
    p.quadraticCurveTo(0, -h * 1.5, l, 0);
    p.quadraticCurveTo(0, h * 1.5, -l, 0);
  } else {
    p.moveTo(-l, 0);
    p.lineTo(0, -h);
    p.lineTo(l, 0);
    p.lineTo(0, h);
  }
  p.closePath();
  const g = ctx.createLinearGradient(-l, -h, l, h);
  g.addColorStop(0, "#f3d27a");
  g.addColorStop(0.55, "#e1a843");
  g.addColorStop(1, "#c4822a");
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = g;
  ctx.fill(p);
  ctx.restore();
  refract(ctx, p, 1.2, "rgba(130,78,20,0.75)", "rgba(255,240,190,0.55)");
  ctx.save();
  ctx.scale(0.58, 0.58);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = "rgba(255,236,180,0.45)";
  ctx.stroke(p);
  ctx.restore();
  ctx.restore();
}

/** Fosfato amónico magnésico: prisma en "tapa de ataúd" */
export function triplePhosphate(ctx: Ctx, x: number, y: number, l: number, rng: Rng, ang = rng.next() * TAU) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const h = l * (0.34 + rng.next() * 0.1);
  const b = l * 0.28;
  const outer = new Path2D();
  outer.moveTo(-l, 0);
  outer.lineTo(-l + b, -h);
  outer.lineTo(l - b, -h);
  outer.lineTo(l, 0);
  outer.lineTo(l - b, h);
  outer.lineTo(-l + b, h);
  outer.closePath();
  ctx.fillStyle = "rgba(236,238,234,0.6)";
  ctx.fill(outer);
  const ix = l - b * 1.45;
  const iy = h * 0.4;
  // facetas
  const facet = (pts: number[], col: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  };
  facet([-l + b, -h, l - b, -h, ix, -iy, -ix, -iy], "rgba(255,255,255,0.45)");
  facet([-l + b, h, l - b, h, ix, iy, -ix, iy], "rgba(190,195,188,0.35)");
  facet([-l, 0, -l + b, -h, -ix, -iy, -ix, iy, -l + b, h], "rgba(215,220,214,0.3)");
  facet([-ix, -iy, ix, -iy, ix, iy, -ix, iy], "rgba(250,252,250,0.35)");
  ctx.beginPath();
  ctx.moveTo(-ix, -iy);
  ctx.lineTo(ix, -iy);
  ctx.lineTo(ix, iy);
  ctx.lineTo(-ix, iy);
  ctx.closePath();
  ctx.moveTo(-l, 0);
  ctx.lineTo(-ix, -iy);
  ctx.moveTo(-l, 0);
  ctx.lineTo(-ix, iy);
  ctx.moveTo(l, 0);
  ctx.lineTo(ix, -iy);
  ctx.moveTo(l, 0);
  ctx.lineTo(ix, iy);
  ctx.moveTo(-l + b, -h);
  ctx.lineTo(-ix, -iy);
  ctx.moveTo(l - b, -h);
  ctx.lineTo(ix, -iy);
  ctx.moveTo(-l + b, h);
  ctx.lineTo(-ix, iy);
  ctx.moveTo(l - b, h);
  ctx.lineTo(ix, iy);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "rgba(80,86,80,0.5)";
  ctx.stroke();
  refract(ctx, outer, 1.4, "rgba(65,70,64,0.8)", "rgba(255,255,255,0.7)");
  ctx.restore();
}

/** Cistina: placa hexagonal incolora, a veces en capas */
export function cystine(ctx: Ctx, x: number, y: number, r: number, rng: Rng, ang = rng.next() * TAU) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const hex = (rr: number, ox = 0, oy = 0, irr = 0.06) => {
    const p = new Path2D();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const k = 1 + (rng.next() - 0.5) * irr;
      const px = ox + Math.cos(a) * rr * k;
      const py = oy + Math.sin(a) * rr * k;
      if (i === 0) p.moveTo(px, py);
      else p.lineTo(px, py);
    }
    p.closePath();
    return p;
  };
  const layers = rng.next() > 0.4 ? 2 : 1;
  for (let L = 0; L < layers; L++) {
    const p = hex(r * (L ? 0.8 : 1), L ? rand(rng, -r * 0.3, r * 0.3) : 0, L ? rand(rng, -r * 0.3, r * 0.3) : 0);
    ctx.fillStyle = "rgba(244,246,248,0.5)";
    ctx.fill(p);
    refract(ctx, p, 1.3, "rgba(70,76,82,0.72)", "rgba(255,255,255,0.75)");
    if (L === 0) ctx.rotate(rand(rng, -0.25, 0.25));
  }
  const inner = hex(r * 0.62, 0, 0, 0.02);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "rgba(110,118,125,0.3)";
  ctx.stroke(inner);
  ctx.restore();
}

/** Oxalato de calcio monohidratado: ovoide o en pesa */
export function caoxMono(ctx: Ctx, x: number, y: number, s: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng.next() * TAU);
  const dumbbell = rng.next() > 0.4;
  const p = dumbbell
    ? radialPath(0, 0, (a) => s * (0.4 + 0.6 * Math.pow(Math.cos(a), 2)), 64)
    : (() => {
        const q = new Path2D();
        q.ellipse(0, 0, s, s * 0.6, 0, 0, TAU);
        return q;
      })();
  ctx.fillStyle = "rgba(248,250,252,0.72)";
  ctx.fill(p);
  refract(ctx, p, 1.3, "rgba(58,64,70,0.8)", "rgba(255,255,255,0.75)");
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "rgba(90,98,105,0.45)";
  ctx.beginPath();
  if (dumbbell) {
    ctx.moveTo(0, -s * 0.38);
    ctx.lineTo(0, s * 0.38);
    ctx.moveTo(s * 0.62 + s * 0.22, 0);
    ctx.ellipse(s * 0.62, 0, s * 0.22, s * 0.18, 0, 0, TAU);
    ctx.moveTo(-s * 0.62 + s * 0.22, 0);
    ctx.ellipse(-s * 0.62, 0, s * 0.22, s * 0.18, 0, 0, TAU);
  } else {
    ctx.ellipse(0, 0, s * 0.55, s * 0.3, 0, 0, TAU);
  }
  ctx.stroke();
  ctx.restore();
}

/** Uratos amorfos: granulación amarillo-parduzca en grumos */
export function urateClump(ctx: Ctx, x: number, y: number, r: number, n: number, rng: Rng) {
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(205,175,125,0.3)");
  g.addColorStop(1, "rgba(205,175,125,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const seeds = Array.from({ length: 4 + rng.int(5) }, () => {
    const a = rng.next() * TAU;
    const d = Math.sqrt(rng.next()) * r * 0.7;
    return [x + Math.cos(a) * d, y + Math.sin(a) * d] as [number, number];
  });
  for (let i = 0; i < n; i++) {
    const [sx, sy] = seeds[rng.int(seeds.length)];
    const a = rng.next() * TAU;
    const d = Math.abs(rng.next() + rng.next() - 1) * r * 0.45;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, 0.7 + rng.next() * 1.5, 0, TAU);
    ctx.fillStyle = rng.next() > 0.4 ? "rgba(150,108,55,0.6)" : "rgba(118,82,40,0.7)";
    ctx.fill();
  }
  ctx.restore();
}

/* --------------------------------------------------------- organismos */

export function trichomonas(ctx: Ctx, x: number, y: number, rng: Rng, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng.next() * TAU);
  ctx.scale(s, s);
  const R = 26;
  // anterior hacia -x (más ancho), posterior hacia +x
  const fr = (a: number) => R * (1 + 0.16 * Math.cos(a - Math.PI));
  const pt = (a: number, extra = 0) => {
    const rr = fr(a) + extra;
    return [Math.cos(a) * rr * 1.25, Math.sin(a) * rr * 0.95] as [number, number];
  };
  const body = new Path2D();
  for (let i = 0; i <= 64; i++) {
    const [px, py] = pt((i / 64) * TAU);
    if (i === 0) body.moveTo(px, py);
    else body.lineTo(px, py);
  }
  body.closePath();
  const g = ctx.createRadialGradient(-6, -4, 2, 0, 0, R * 1.3);
  g.addColorStop(0, "rgba(232,234,220,0.7)");
  g.addColorStop(1, "rgba(198,202,184,0.85)");
  ctx.fillStyle = g;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  granules(ctx, 4, 0, R * 1.1, 110, 0.9, "rgba(90,92,72,0.35)", rng);
  ctx.beginPath();
  ctx.ellipse(-R * 0.6, 0, 8, 5.5, 0.2, 0, TAU);
  ctx.fillStyle = "rgba(140,142,118,0.4)";
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = "rgba(85,88,68,0.5)";
  ctx.stroke();
  ctx.restore();
  refract(ctx, body, 1.1, "rgba(80,84,66,0.7)", "rgba(255,255,245,0.5)");
  // axostilo que sobresale por el polo posterior
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-R * 0.5, 0);
  ctx.lineTo(R * 1.15 + R * 0.75, 0);
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = "rgba(105,110,90,0.6)";
  ctx.stroke();
  // 4 flagelos anteriores
  const [ax, ay] = pt(Math.PI);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = "rgba(95,100,82,0.62)";
  for (const sp of [-0.5, -0.17, 0.17, 0.5]) {
    const d = Math.PI + sp;
    const L = R * (1.5 + rng.next() * 0.4);
    const ph = rng.next() * TAU;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const wv = Math.sin(t * TAU * 1.3 + ph) * 3 * t;
      const px = ax + Math.cos(d) * L * t - Math.sin(d) * wv;
      const py = ay + Math.sin(d) * L * t + Math.cos(d) * wv;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // membrana ondulante en el borde lateral
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const a = Math.PI * 1.05 + t * Math.PI * 0.68;
    const [px, py] = pt(a, 2.5 + 3 * Math.abs(Math.sin(t * Math.PI * 5)));
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(92,96,78,0.6)";
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255,255,248,0.25)";
  ctx.stroke();
  ctx.restore();
}

export function sperm(ctx: Ctx, x: number, y: number, rng: Rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rng.next() * TAU);
  const head = new Path2D();
  head.ellipse(0, 0, 11, 7, 0, 0, TAU);
  ctx.fillStyle = "rgba(230,232,220,0.85)";
  ctx.fill(head);
  ctx.beginPath();
  ctx.ellipse(-3.5, 0, 6.5, 5.5, 0, 0, TAU);
  ctx.fillStyle = "rgba(255,255,250,0.35)";
  ctx.fill();
  refract(ctx, head, 1.1, "rgba(78,82,68,0.78)", "rgba(255,255,248,0.55)");
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(31, 0.5);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(118,120,102,0.7)";
  ctx.stroke();
  const ph = rng.next() * TAU;
  const A = 5 + rng.next() * 6;
  let px = 31;
  let py = 0.5;
  for (let i = 1; i <= 40; i++) {
    const t = i / 40;
    const nx = 31 + t * 200;
    const ny = A * t * Math.sin(t * 9 + ph);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(nx, ny);
    ctx.lineWidth = 1.7 - t * 1.1;
    ctx.strokeStyle = `rgba(110,112,95,${0.65 - t * 0.3})`;
    ctx.stroke();
    px = nx;
    py = ny;
  }
  ctx.restore();
}

/* ---------------------------------------------------------- muestras */

export const UROANALISIS: Specimen[] = [
  {
    id: "oxalato",
    name: "Cristales de oxalato de calcio",
    area: "uroanalisis",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "obstetricia", "farmacia"],
    level: 1,
    stain: "Sedimento urinario sin tinción",
    hint: "Cristales incoloros en 'sobre de carta': cuadrados con una X.",
    explanation: "Oxalato de calcio dihidratado: cristales octaédricos en sobre de carta. Frecuentes en orina ácida; en exceso se asocian a litiasis.",
    slideTint: "#d8d6b8",
    minMag: 40,
    draw: (ctx, rng) => {
      urineBackground(ctx, rng);
      oxalate(ctx, C, C, 16, rng);
      for (let i = 0; i < 60; i++) oxalate(ctx, rng.next() * FIELD, rng.next() * FIELD, 5 + rng.next() * 12, rng);
    }
  },
  {
    id: "levaduras",
    name: "Levaduras (Candida)",
    area: "uroanalisis",
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "obstetricia", "farmacia"],
    level: 1,
    stain: "Sedimento urinario sin tinción",
    hint: "Pequeñas estructuras ovaladas, refringentes, algunas con gemación.",
    explanation: "Levaduras en sedimento urinario: células ovaladas con gemación y a veces pseudohifas. Sugieren infección o contaminación por Candida.",
    slideTint: "#cfd6b4",
    minMag: 40,
    draw: (ctx, rng) => {
      urineBackground(ctx, rng);
      for (let i = 0; i < 14; i++) yeast(ctx, C + (rng.next() - 0.5) * 90, C + (rng.next() - 0.5) * 90, rng);
      for (let i = 0; i < 140; i++) yeast(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
    }
  },
  {
    id: "hematies-orina",
    name: "Hematíes en orina",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 1,
    stain: SED,
    hint: "Discos pequeños, pálidos y amarillentos, sin núcleo y de doble contorno; algunos crenados o con protrusiones.",
    explanation: "Hematuria: eritrocitos de ~7 µm sin núcleo. Los crenados aparecen en orina concentrada; los dismórficos (acantocitos) orientan a sangrado de origen glomerular.",
    slideTint: "#dcc8a8",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 2 });
      const kindOf = (): RbcKind => {
        const v = rng.next();
        return v < 0.62 ? "normal" : v < 0.8 ? "crenado" : v < 0.95 ? "dismorfico" : "fantasma";
      };
      scatterOut(rng, 160, 80, (x, y) => urineRbc(ctx, x, y, rng, kindOf()));
      scatterOut(rng, 5, 200, (x, y) => urineWbc(ctx, x, y, rng));
      const core: [number, number, RbcKind][] = [
        [0, 0, "normal"], [36, -10, "crenado"], [-34, 8, "normal"], [6, 38, "dismorfico"],
        [-10, -38, "normal"], [44, 30, "normal"], [-40, -36, "crenado"], [70, -36, "dismorfico"]
      ];
      core.forEach(([dx, dy, k]) => urineRbc(ctx, C + dx + rand(rng, -3, 3), C + dy + rand(rng, -3, 3), rng, k));
    }
  },
  {
    id: "leucocitos-orina",
    name: "Leucocitos en orina (piuria)",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 1,
    stain: SED,
    hint: "Células redondas y granulosas, mayores que un hematíe, con núcleo lobulado tenue; bacterias alrededor.",
    explanation: "Piuria: neutrófilos de 10–12 µm con citoplasma granular. Asociada a bacteriuria orienta a infección urinaria; se confirma con urocultivo.",
    slideTint: "#d6d3c2",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1 });
      for (let i = 0; i < 1600; i++) urineBact(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
      // grumos de leucocitos
      for (let k = 0; k < 10; k++) {
        const cx = rng.next() * FIELD;
        const cy = rng.next() * FIELD;
        if (Math.hypot(cx - C, cy - C) < 200) continue;
        for (let i = 0; i < 2 + rng.int(5); i++) urineWbc(ctx, cx + rand(rng, -50, 50), cy + rand(rng, -50, 50), rng);
      }
      scatterOut(rng, 70, 120, (x, y) => urineWbc(ctx, x, y, rng));
      scatterOut(rng, 12, 120, (x, y) => urineRbc(ctx, x, y, rng));
      const core: [number, number][] = [[0, 0], [46, -8], [-44, 10], [8, 46], [-12, -44], [44, 40], [-46, -38]];
      core.forEach(([dx, dy]) => urineWbc(ctx, C + dx + rand(rng, -4, 4), C + dy + rand(rng, -4, 4), rng));
      for (let i = 0; i < 60; i++) urineBact(ctx, C + rand(rng, -110, 110), C + rand(rng, -110, 110), rng);
    }
  },
  {
    id: "epitelial-escamosa",
    name: "Células epiteliales escamosas",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 1,
    stain: SED,
    hint: "Células muy grandes, planas y poligonales, con bordes plegados y un núcleo pequeño central.",
    explanation: "Epitelio escamoso de uretra distal y vagina: la célula más grande del sedimento. En abundancia indica contaminación de la muestra por mala técnica de recolección (chorro medio).",
    slideTint: "#d9d8c8",
    minMag: 10,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 0 });
      scatterOut(rng, 7, 380, (x, y) => squame(ctx, x, y, 90 + rng.next() * 40, rng));
      scatterOut(rng, 25, 200, (x, y) => urineRbc(ctx, x, y, rng));
      scatterOut(rng, 12, 200, (x, y) => urineWbc(ctx, x, y, rng));
      squame(ctx, C, C, 125, rng);
    }
  },
  {
    id: "tubular-renal",
    name: "Células del epitelio tubular renal",
    area: "uroanalisis",
    careers: URO_RENAL,
    level: 2,
    stain: SED,
    hint: "Células redondeadas o cúbicas, mayores que un leucocito, con un núcleo grande, único, redondo y excéntrico.",
    explanation: "Epitelio tubular renal: su aumento indica daño tubular (necrosis tubular aguda, nefrotoxicidad, rechazo de trasplante). Se distingue del leucocito por su núcleo único y redondo.",
    slideTint: "#d6d2bc",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1 });
      scatterOut(rng, 22, 180, (x, y) => urineWbc(ctx, x, y, rng));
      scatterOut(rng, 14, 180, (x, y) => tubularCell(ctx, x, y, rng));
      scatterOut(rng, 30, 150, (x, y) => urineRbc(ctx, x, y, rng));
      tubularCell(ctx, C - 30, C - 6, rng);
      tubularCell(ctx, C + 32, C - 14, rng);
      tubularCell(ctx, C + 4, C + 44, rng);
      urineWbc(ctx, C + 110, C + 60, rng);
      urineWbc(ctx, C - 105, C + 70, rng);
    }
  },
  {
    id: "cilindro-hialino",
    name: "Cilindro hialino",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 2,
    stain: SED,
    hint: "Cilindro transparente, de bordes paralelos y extremos redondeados; muy poco contraste.",
    explanation: "Cilindro hialino: matriz de uromodulina (proteína de Tamm-Horsfall) sin inclusiones. Pocos pueden verse tras ejercicio o deshidratación; abundantes sugieren nefropatía. Se observa mejor bajando la luz.",
    slideTint: "#dedcd0",
    minMag: 10,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 2, clear: 300 });
      scatterOut(rng, 2, 420, (x, y) => cast(ctx, x, y, rng.next() * TAU, rng, "hialino", 260 + rng.next() * 120, 46));
      scatterOut(rng, 20, 250, (x, y) => urineRbc(ctx, x, y, rng));
      scatterOut(rng, 10, 250, (x, y) => urineWbc(ctx, x, y, rng));
      cast(ctx, C, C, rand(rng, -0.6, 0.6), rng, "hialino", 400, 52);
    }
  },
  {
    id: "cilindro-granuloso",
    name: "Cilindro granuloso",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 2,
    stain: SED,
    hint: "Cilindro con abundantes gránulos finos o gruesos dentro de la matriz.",
    explanation: "Cilindro granuloso: los gránulos provienen de la degeneración de células atrapadas o de agregados proteicos. Abundante indica enfermedad renal, por ejemplo necrosis tubular aguda.",
    slideTint: "#d8d4bd",
    minMag: 10,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 300 });
      scatterOut(rng, 2, 420, (x, y) => cast(ctx, x, y, rng.next() * TAU, rng, rng.next() > 0.5 ? "granuloso" : "hialino", 240 + rng.next() * 120, 48));
      scatterOut(rng, 20, 250, (x, y) => urineRbc(ctx, x, y, rng));
      scatterOut(rng, 12, 250, (x, y) => urineWbc(ctx, x, y, rng));
      scatterOut(rng, 6, 250, (x, y) => tubularCell(ctx, x, y, rng));
      cast(ctx, C, C, rand(rng, -0.6, 0.6), rng, "granuloso", 360, 56);
    }
  },
  {
    id: "cilindro-hematico",
    name: "Cilindro hemático",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 3,
    stain: SED,
    hint: "Cilindro amarillo-anaranjado repleto de hematíes apretados.",
    explanation: "Cilindro hemático: eritrocitos atrapados en la matriz tubular. Demuestra que la hematuria es de origen renal y es característico de la glomerulonefritis.",
    slideTint: "#dcbf9c",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 300 });
      scatterOut(rng, 150, 230, (x, y) => urineRbc(ctx, x, y, rng, rng.next() < 0.25 ? "dismorfico" : rng.next() < 0.2 ? "crenado" : "normal"));
      scatterOut(rng, 1, 450, (x, y) => cast(ctx, x, y, rng.next() * TAU, rng, "hialino", 260, 44));
      scatterOut(rng, 8, 230, (x, y) => urineWbc(ctx, x, y, rng));
      cast(ctx, C, C, rand(rng, -0.6, 0.6), rng, "hematico", 330, 54);
    }
  },
  {
    id: "cilindro-leucocitario",
    name: "Cilindro leucocitario",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 3,
    stain: SED,
    hint: "Cilindro que contiene leucocitos granulosos con núcleos lobulados dentro de la matriz.",
    explanation: "Cilindro leucocitario: indica inflamación del parénquima renal. Es característico de la pielonefritis y la nefritis intersticial, y la distingue de una cistitis.",
    slideTint: "#d6d4c2",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 300 });
      for (let i = 0; i < 900; i++) urineBact(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
      scatterOut(rng, 60, 230, (x, y) => urineWbc(ctx, x, y, rng));
      scatterOut(rng, 1, 450, (x, y) => cast(ctx, x, y, rng.next() * TAU, rng, "granuloso", 240, 46));
      cast(ctx, C, C, rand(rng, -0.6, 0.6), rng, "leucocitario", 340, 62);
    }
  },
  {
    id: "cilindro-cereo",
    name: "Cilindro céreo",
    area: "uroanalisis",
    careers: URO_RENAL,
    level: 3,
    stain: SED,
    hint: "Cilindro ancho, homogéneo y muy refringente, de bordes nítidos con muescas y extremos romos.",
    explanation: "Cilindro céreo: etapa final de la degeneración de los cilindros por estasis tubular prolongada. Se asocia a insuficiencia renal crónica avanzada.",
    slideTint: "#d8d3b0",
    minMag: 10,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 300 });
      scatterOut(rng, 2, 430, (x, y) => cast(ctx, x, y, rng.next() * TAU, rng, rng.next() > 0.5 ? "granuloso" : "hialino", 240 + rng.next() * 100, 46));
      scatterOut(rng, 15, 250, (x, y) => urineRbc(ctx, x, y, rng));
      scatterOut(rng, 10, 250, (x, y) => urineWbc(ctx, x, y, rng));
      cast(ctx, C, C, rand(rng, -0.6, 0.6), rng, "cereo", 340, 72);
    }
  },
  {
    id: "acido-urico",
    name: "Cristales de ácido úrico",
    area: "uroanalisis",
    careers: URO_CRYSTAL,
    level: 1,
    stain: SED,
    hint: "Cristales amarillo-ámbar romboidales o en forma de limón, a veces agrupados en rosetas.",
    explanation: "Ácido úrico: cristales de orina ácida. Se observan en gota, síndrome de lisis tumoral y tratamiento citotóxico; en exceso favorecen la litiasis úrica.",
    slideTint: "#e0c78a",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 260 });
      scatterOut(rng, 45, 170, (x, y) => uricAcid(ctx, x, y, 10 + rng.next() * 26, rng));
      scatterOut(rng, 15, 170, (x, y) => urineRbc(ctx, x, y, rng));
      // roseta central
      const n = 4 + rng.int(2);
      const a0 = rng.next() * TAU;
      for (let i = 0; i < n; i++) uricAcid(ctx, C + rand(rng, -4, 4), C + rand(rng, -4, 4), 40 + rng.next() * 12, rng, a0 + (i / n) * Math.PI + rand(rng, -0.15, 0.15));
      uricAcid(ctx, C + 85, C - 50, 26, rng);
    }
  },
  {
    id: "fosfato-triple",
    name: "Cristales de fosfato amónico magnésico",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 1,
    stain: SED,
    hint: "Prismas incoloros y brillantes con forma de 'tapa de ataúd'.",
    explanation: "Fosfato amónico magnésico (estruvita o fosfato triple): cristales de orina alcalina asociados a infección por bacterias productoras de ureasa como Proteus, y a cálculos coraliformes.",
    slideTint: "#dcdccf",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 280 });
      for (let i = 0; i < 1200; i++) urineBact(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
      scatterOut(rng, 22, 220, (x, y) => triplePhosphate(ctx, x, y, 22 + rng.next() * 50, rng));
      scatterOut(rng, 20, 200, (x, y) => urineWbc(ctx, x, y, rng));
      triplePhosphate(ctx, C, C, 95, rng, rand(rng, -0.5, 0.5));
    }
  },
  {
    id: "cistina",
    name: "Cristales de cistina",
    area: "uroanalisis",
    careers: URO_CRYSTAL,
    level: 3,
    stain: SED,
    hint: "Placas hexagonales incoloras y delgadas, a veces superpuestas en capas.",
    explanation: "Cistina: cristales siempre patológicos de orina ácida. Indican cistinuria, un trastorno hereditario del transporte de aminoácidos que causa litiasis recurrente.",
    slideTint: "#dcdcd4",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 260 });
      scatterOut(rng, 16, 200, (x, y) => cystine(ctx, x, y, 20 + rng.next() * 30, rng));
      scatterOut(rng, 15, 200, (x, y) => urineRbc(ctx, x, y, rng));
      cystine(ctx, C, C, 62, rng);
      cystine(ctx, C + 70, C + 55, 34, rng);
    }
  },
  {
    id: "oxalato-monohidratado",
    name: "Oxalato de calcio monohidratado",
    area: "uroanalisis",
    careers: URO_CRYSTAL,
    level: 2,
    stain: SED,
    hint: "Cristales incoloros pequeños, ovalados o en forma de pesa (reloj de arena).",
    explanation: "Oxalato de calcio monohidratado: formas ovoides o en pesa, a menudo junto a cristales dihidratados en sobre. Su abundancia es característica de la intoxicación por etilenglicol.",
    slideTint: "#dad9cc",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 240 });
      scatterOut(rng, 90, 120, (x, y) => caoxMono(ctx, x, y, 7 + rng.next() * 9, rng));
      scatterOut(rng, 10, 150, (x, y) => oxalate(ctx, x, y, 6 + rng.next() * 6, rng));
      scatterOut(rng, 15, 150, (x, y) => urineRbc(ctx, x, y, rng));
      const core: [number, number][] = [[0, 0], [30, -18], [-28, 14], [10, 34], [-20, -30], [44, 24]];
      core.forEach(([dx, dy]) => caoxMono(ctx, C + dx, C + dy, 13 + rng.next() * 4, rng));
    }
  },
  {
    id: "uratos-amorfos",
    name: "Uratos amorfos",
    area: "uroanalisis",
    careers: URO_CRYSTAL,
    level: 1,
    stain: SED,
    hint: "Granulación fina amarillo-parduzca agrupada en masas, sin forma cristalina definida.",
    explanation: "Uratos amorfos: precipitan en orina ácida y refrigerada (sedimento rosado en 'polvo de ladrillo'). No tienen significado clínico y se disuelven al calentar la muestra.",
    slideTint: "#dcc4a6",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 1, clear: 240, base: "#e9e4d8" });
      for (let i = 0; i < 60; i++) urateClump(ctx, rng.next() * FIELD, rng.next() * FIELD, 30 + rng.next() * 70, 200 + rng.int(300), rng);
      for (let i = 0; i < 2500; i++) {
        ctx.beginPath();
        ctx.arc(rng.next() * FIELD, rng.next() * FIELD, 0.6 + rng.next() * 1.1, 0, TAU);
        ctx.fillStyle = "rgba(140,100,52,0.45)";
        ctx.fill();
      }
      scatterOut(rng, 3, 300, (x, y) => uricAcid(ctx, x, y, 14 + rng.next() * 10, rng));
      urateClump(ctx, C, C, 110, 1400, rng);
    }
  },
  {
    id: "trichomonas",
    name: "Trichomonas vaginalis",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 2,
    stain: SED,
    hint: "Organismo piriforme algo mayor que un leucocito, con flagelos anteriores, membrana ondulante lateral y axostilo.",
    explanation: "Trichomonas vaginalis: protozoo flagelado de transmisión sexual. En fresco se reconoce por su movilidad en sacudidas; se diferencia del leucocito por los flagelos y la membrana ondulante.",
    slideTint: "#d4d6c4",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 3, clear: 260 });
      scatterOut(rng, 40, 140, (x, y) => urineWbc(ctx, x, y, rng));
      scatterOut(rng, 6, 200, (x, y) => trichomonas(ctx, x, y, rng, 0.85 + rng.next() * 0.3));
      for (let i = 0; i < 500; i++) urineBact(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
      urineWbc(ctx, C + 75, C + 45, rng);
      urineWbc(ctx, C - 80, C - 40, rng);
      trichomonas(ctx, C, C, rng, 1.05);
    }
  },
  {
    id: "espermatozoides",
    name: "Espermatozoides",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 1,
    stain: SED,
    hint: "Cabeza ovalada pequeña y refringente con una cola larga y delgada.",
    explanation: "Espermatozoides en orina: frecuentes en varones tras la eyaculación o en mujeres por contaminación; se informan según el protocolo del laboratorio y son relevantes en la evaluación médico-legal.",
    slideTint: "#d8d8ca",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 2, clear: 300 });
      scatterOut(rng, 60, 150, (x, y) => sperm(ctx, x, y, rng));
      scatterOut(rng, 10, 150, (x, y) => urineWbc(ctx, x, y, rng));
      for (let i = 0; i < 4; i++) sperm(ctx, C + rand(rng, -50, 50), C + rand(rng, -50, 50), rng);
    }
  },
  {
    id: "bacteriuria",
    name: "Bacteriuria",
    area: "uroanalisis",
    careers: URO_ALL,
    level: 1,
    stain: SED,
    hint: "Innumerables bastoncitos y puntos diminutos que cubren todo el campo.",
    explanation: "Bacteriuria: en orina recién emitida y con leucocitos sugiere infección urinaria; sin leucocitos o en muestra no refrigerada suele ser contaminación. Se confirma con urocultivo.",
    slideTint: "#d4d3c0",
    minMag: 40,
    draw: (ctx, rng) => {
      sedimentBg(ctx, rng, { squames: 2, clear: 250 });
      for (let i = 0; i < 9000; i++) urineBact(ctx, rng.next() * FIELD, rng.next() * FIELD, rng);
      for (let i = 0; i < 500; i++) urineBact(ctx, C + rand(rng, -120, 120), C + rand(rng, -120, 120), rng);
      scatterOut(rng, 10, 180, (x, y) => urineWbc(ctx, x, y, rng));
    }
  }
];
