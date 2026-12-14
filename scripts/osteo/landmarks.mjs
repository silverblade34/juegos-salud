// Calcula accidentes óseos a partir de la geometría real (STL BodyParts3D, mm).
// Fracciones de caja: x 0=min X (lateral en huesos derechos / derecha en impares) .. 1=max X (medial / izquierda)
// y 0=anterior .. 1=posterior, z 0=inferior .. 1=superior.
import fs from "fs";

const D = { sup: [0, 0, 1], inf: [0, 0, -1], ant: [0, -1, 0], post: [0, 1, 0], med: [1, 0, 0], lat: [-1, 0, 0] };
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const b = fs.readFileSync(`stl/${name}.stl`);
  const n = b.readUInt32LE(80);
  const seen = new Set();
  const v = [];
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) {
      const o = 84 + t * 50 + 12 + k * 12;
      const p = [b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8)];
      const key = p.map((x) => Math.round(x * 100)).join();
      if (!seen.has(key)) { seen.add(key); v.push(p); }
    }
  cache.set(name, v);
  return v;
}
const bbox = (v) => {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of v) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[a]); mx[a] = Math.max(mx[a], p[a]); }
  return { mn, mx };
};
const dirv = (d) => {
  const r = [0, 0, 0];
  for (const [k, w] of Object.entries(d)) for (let a = 0; a < 3; a++) r[a] += D[k][a] * w;
  return r;
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function select(all, bb, box = {}) {
  return all.filter((p) => ["x", "y", "z"].every((ax, a) => {
    const r = box[ax];
    if (!r) return true;
    const f = (p[a] - bb.mn[a]) / (bb.mx[a] - bb.mn[a]);
    return f >= r[0] && f <= r[1];
  }));
}

function evalRule(bone, rule, done) {
  const meshes = rule.mesh ? [].concat(rule.mesh) : bone.files;
  const all = meshes.flatMap(load);
  const bb = bbox(rule.frame === "bone" && rule.mesh ? bone.files.flatMap(load) : all);
  const pts = select(all, bb, rule.box);
  if (!pts.length && !["mid", "near"].includes(rule.mode)) throw new Error(`${bone.id}:${rule.id} sin vértices`);
  const mode = rule.mode ?? "max";
  if (mode === "max") {
    const d = dirv(rule.dir);
    let best = pts[0], bs = -1e9;
    for (const p of pts) { const s = dot(p, d); if (s > bs) { bs = s; best = p; } }
    return best;
  }
  if (mode === "center" || mode === "snap") {
    const c = [0, 1, 2].map((a) => pts.reduce((s, p) => s + p[a], 0) / pts.length);
    if (mode === "center") return c;
    let best = pts[0];
    for (const p of pts) if (dist(p, c) < dist(best, c)) best = p;
    return best;
  }
  if (mode === "rim") {
    // centro del borde de una cavidad: centroide del porcentaje de vértices más salientes en `dir`
    const d = dirv(rule.dir);
    const top = [...pts].sort((a, b) => dot(b, d) - dot(a, d)).slice(0, Math.max(8, Math.round(pts.length * (rule.frac ?? 0.12))));
    return [0, 1, 2].map((a) => top.reduce((s, p) => s + p[a], 0) / top.length);
  }
  if (mode === "mid") {
    const a = done[rule.a], b = done[rule.b];
    const off = rule.off ?? [0, 0, 0];
    return [0, 1, 2].map((i) => (a[i] + b[i]) / 2 + off[i]);
  }
  if (mode === "near") {
    const r = done[rule.ref];
    let cand = pts;
    if (rule.beyond) { const d = dirv(rule.beyond); cand = pts.filter((p) => dot(p, d) > dot(r, d) + 1.5); }
    let best = cand[0];
    for (const p of cand) if (dist(p, r) < dist(best, r)) best = p;
    return best;
  }
  if (false) {
    const r = done[rule.ref];
    let best = pts[0];
    for (const p of pts) if (dist(p, r) < dist(best, r)) best = p;
    return best;
  }
  if (mode === "hole") {
    // punto de máxima holgura en el plano perpendicular a `axis`
    const ax = { x: 0, y: 1, z: 2 }[rule.axis];
    const [u, w] = [0, 1, 2].filter((a) => a !== ax);
    const sb = bbox(pts);
    let best = null, bs = -1;
    const N = 40;
    for (let i = 1; i < N; i++)
      for (let j = 1; j < N; j++) {
        const cu = sb.mn[u] + ((sb.mx[u] - sb.mn[u]) * i) / N;
        const cw = sb.mn[w] + ((sb.mx[w] - sb.mn[w]) * j) / N;
        let m = 1e9;
        for (const p of pts) { const d2 = Math.hypot(p[u] - cu, p[w] - cw); if (d2 < m) m = d2; }
        if (m <= bs) continue;
        if (rule.enclosed !== false) {
          // debe haber hueso alrededor en los 8 sectores (un agujero de verdad, no espacio vacío)
          const sec = new Array(8).fill(false);
          for (const p of pts) {
            const du = p[u] - cu, dw = p[w] - cw;
            if (Math.hypot(du, dw) > m * 3.5) continue;
            sec[Math.floor(((Math.atan2(dw, du) + Math.PI) / (2 * Math.PI)) * 8) % 8] = true;
          }
          if (!sec.every(Boolean)) continue;
        }
        bs = m; best = [cu, cw];
      }
    const out = [0, 0, 0];
    out[u] = best[0]; out[w] = best[1];
    const near = pts.filter((p) => Math.hypot(p[u] - best[0], p[w] - best[1]) < bs * 1.6);
    out[ax] = (near.length ? near : pts).reduce((s, p) => s + p[ax], 0) / (near.length || pts.length);
    if (rule.snap) { let b2 = pts[0]; for (const p of pts) if (dist(p, out) < dist(b2, out)) b2 = p; return b2; }
    return out;
  }
  if (mode === "junction") {
    // vértice del primer grupo que está más cerca de todos los demás huesos a la vez
    const others = rule.with.map((m) => load(m));
    let best = null, bs = 1e9;
    for (const p of pts) {
      let worst = 0;
      for (const o of others) {
        let m = 1e9;
        for (const q of o) { const d2 = Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]); if (d2 < m) m = d2; if (m < 1) break; }
        worst = Math.max(worst, m);
        if (worst > bs) break;
      }
      if (worst < bs) { bs = worst; best = p; }
    }
    return best;
  }
  throw new Error("modo " + mode);
}

const R = (id, dir, box, extra = {}) => ({ id, dir, box, ...extra });
const BONES = (await import("./rules.mjs")).default;
const out = {};
for (const bone of BONES) {
  const done = {};
  for (const r of bone.rules) {
    try {
      const p = evalRule(bone, r, done);
      done[r.id] = p;
      if (!r.id.startsWith("_")) out[`${bone.id}:${r.id}`] = p.map((x) => Math.round(x * 10) / 10);
    } catch (e) { console.error(String(e)); }
  }
}
const lines = Object.entries(out).map(([k, v]) => `  "${k}": [${v.join(", ")}]`);
fs.writeFileSync("positions.out.ts", lines.join(",\n"));
console.log(Object.keys(out).length, "puntos");
