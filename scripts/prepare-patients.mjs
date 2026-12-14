/**
 * Prepara los avatares de pacientes de Guardia a partir de Microsoft Rocketbox (licencia MIT,
 * https://github.com/microsoft/Microsoft-Rocketbox). No forma parte del build.
 *
 * Uso: node scripts/prepare-patients.mjs <carpeta-con-los-avatares-descargados>
 *   (cada avatar en <carpeta>/<Nombre>/ con su .fbx y sus .tga, como en el repositorio)
 *
 * Por avatar genera en public/models/pacientes/<slug>/:
 *   model.fbx          malla con esqueleto (sin cambios)
 *   body.webp, head.webp, hair.webp      color (1024 px; hair con alfa)
 *   body_n.webp, head_n.webp             mapas normales
 *   body_m.png, head_m.png               máscaras: R = piel, G = labios (cabeza) / manos (cuerpo),
 *                                         B = escleras (cabeza)
 * Con `bare: true` arremanga los antebrazos (la tela del antebrazo pasa a piel), para que
 * los signos de la piel del brazo (vía, habones, punciones) se vean sobre la piel.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const require = createRequire(path.join(process.argv[2] ?? ".", "x.js"));
let sharp;
try {
  sharp = require("sharp");
} catch {
  sharp = (await import("sharp")).default;
}

globalThis.self = globalThis;
globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }), createElement: () => ({ style: {}, getContext: () => null }) };
const THREE = await import(path.join(ROOT, "node_modules/three/build/three.module.js"));
const { FBXLoader } = await import(path.join(ROOT, "node_modules/three/examples/jsm/loaders/FBXLoader.js"));
const { TGALoader } = await import(path.join(ROOT, "node_modules/three/examples/jsm/loaders/TGALoader.js"));
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
const quiet = console.warn;
console.warn = (...a) => (String(a[0]).startsWith("THREE.") ? undefined : quiet(...a));

export const AVATARS = [
  { src: "Female_Adult_08", slug: "mujer-joven", bare: false, shortSleeves: true },
  { src: "Female_Adult_09", slug: "mujer-mayor", bare: true },
  { src: "Male_Adult_09", slug: "varon-joven", bare: false, shortSleeves: true },
  { src: "Male_Adult_03", slug: "varon-mayor", bare: true }
];

const SIZE = 1024;
const MASK = 512;

const buf = (f) => {
  const b = fs.readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const tga = (f) => new TGALoader().parse(buf(f));

function loadFbx(file) {
  const o = new FBXLoader().parse(buf(file), "");
  o.updateMatrixWorld(true);
  let mesh;
  o.traverse((x) => x.isSkinnedMesh && (mesh = x));
  return mesh;
}

/** Imagen RGBA en memoria a partir del TGA, ya reducida a `size` */
async function rgba(file, w, h) {
  const t = tga(file);
  const { data } = await sharp(Buffer.from(t.data.buffer, t.data.byteOffset, t.data.byteLength), { raw: { width: t.width, height: t.height, channels: 4 } })
    .resize(w, h)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), w, h };
}

/** Rellena un triángulo en espacio UV llamando a `fn(x, y, b0, b1, b2)` por pixel */
function raster(uv, w, h, fn) {
  const P = uv.map(([u, v]) => [u * w, (1 - v) * h]);
  const minX = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0])));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
  const minY = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1])));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
  const [a, b, c] = P;
  const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (Math.abs(den) < 1e-9) return;
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const l0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den;
      const l1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den;
      const l2 = 1 - l0 - l1;
      // margen de medio pixel para no dejar costuras entre triángulos
      if (l0 >= -0.02 && l1 >= -0.02 && l2 >= -0.02) fn(x, y, l0, l1, l2);
    }
}

function hsv(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx / 255 };
}
/** Piel: tono cálido, saturación media y suficientemente clara (excluye cabello, tela y sombras) */
const isSkin = (r, g, b) => {
  const { h, s, v } = hsv(r, g, b);
  return (h <= 40 || h >= 350) && s >= 0.18 && s <= 0.62 && v >= 0.4 && r >= g && g >= b * 0.85;
};

const LIPS = /MUpperLip|MBottomLip|RUpperlip|LUpperlip|MouthCorner|MouthBottom/;
const EYES = /^Bip01_[LR]Eye$/;
const MOUTH_IN = /MTongue/;
const HANDS = /_(Hand|Finger\d*)$/;
const FORE = /_Forearm$/;
const LIMB_SKIN = /_(Hand|Finger\d*|Forearm)$|Neck|Head/;
const UPPER_ARM = /_(UpperArm|Clavicle)$/;

async function prepare(dir, a) {
  const src = path.join(dir, a.src);
  const files = fs.readdirSync(src);
  const tex = (suffix) => path.join(src, files.find((f) => f.endsWith(suffix)));
  const out = path.join(ROOT, "public/models/pacientes", a.slug);
  fs.mkdirSync(out, { recursive: true });

  const mesh = loadFbx(path.join(src, `${a.src}.fbx`));
  const g = mesh.geometry;
  const bones = mesh.skeleton.bones.map((b) => b.name);
  const si = g.attributes.skinIndex;
  const sw = g.attributes.skinWeight;
  const uvA = g.attributes.uv;
  const pos = g.attributes.position;

  // eje del antebrazo (en pose de reposo) para saber qué tan cerca del codo está cada vértice
  const bonePos = (name) => {
    const b = mesh.skeleton.bones[bones.indexOf(name)];
    return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  };
  const fore = {};
  for (const s of ["L", "R"]) {
    const e = bonePos(`Bip01_${s}_Forearm`);
    const w = bonePos(`Bip01_${s}_Hand`);
    fore[s] = { e, d: w.clone().sub(e) };
  }
  const v = new THREE.Vector3();
  // cuero cabelludo: por encima de la línea del cabello o detrás de las orejas y arriba
  const brow = bonePos("Bip01_MMiddleEyebrow");
  const eyeZ = bonePos("Bip01_LEye").z;
  const jawY = bonePos("Bip01_MJaw").y;
  const scalp = (i) => {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    return v.y > brow.y + 5.5 || (v.z < eyeZ - 11 && v.y > jawY + 2);
  };
  const tAlong = (i, side) => {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const { e, d } = fore[side];
    return v.clone().sub(e).dot(d) / d.lengthSq();
  };

  const dominant = (i) => {
    let best = 0;
    let bi = 0;
    for (let k = 0; k < 4; k++) {
      const wgt = sw.getComponent(i, k);
      if (wgt > best) {
        best = wgt;
        bi = si.getComponent(i, k);
      }
    }
    return bones[bi];
  };
  /** Bone que domina el triángulo (el más repetido entre sus 3 vértices) */
  const triBone = (i0) => {
    const n = [dominant(i0), dominant(i0 + 1), dominant(i0 + 2)];
    return n[0] === n[1] || n[0] === n[2] ? n[0] : n[1] === n[2] ? n[1] : n[0];
  };

  const body = await rgba(tex("_body_color.tga"), SIZE, SIZE);
  const head = await rgba(tex("_head_color.tga"), SIZE, SIZE);
  const bodyN = await rgba(tex("_body_normal.tga"), SIZE, SIZE);
  const headN = await rgba(tex("_head_normal.tga"), SIZE, SIZE);
  const bodyM = new Uint8ClampedArray(SIZE * SIZE * 4);
  const headM = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let i = 3; i < bodyM.length; i += 4) bodyM[i] = headM[i] = 255;

  // color de piel de referencia: mediana de los pixeles de piel de las manos
  const handSkin = [];
  const tris = [];
  for (const grp of g.groups) {
    for (let i = grp.start; i < grp.start + grp.count; i += 3) {
      tris.push({ i, mat: grp.materialIndex, bone: triBone(i), uv: [0, 1, 2].map((k) => [uvA.getX(i + k), uvA.getY(i + k)]) });
    }
  }
  for (const t of tris) {
    if (t.mat !== 0 || !HANDS.test(t.bone)) continue;
    raster(t.uv, SIZE, SIZE, (x, y) => {
      const p = (y * SIZE + x) * 4;
      const [r, gg, b] = [body.data[p], body.data[p + 1], body.data[p + 2]];
      if (isSkin(r, gg, b)) handSkin.push([r, gg, b]);
    });
  }
  const med = (k) => handSkin.map((c) => c[k]).sort((p, q) => p - q)[Math.floor(handSkin.length / 2)] ?? [200, 150, 120][k];
  const skinRef = [med(0), med(1), med(2)];

  for (const t of tris) {
    const side = /_L_/.test(t.bone) ? "L" : "R";
    if (t.mat === 1) {
      const lips = LIPS.test(t.bone);
      const eye = EYES.test(t.bone);
      const inside = MOUTH_IN.test(t.bone);
      const sc = [0, 1, 2].map((k) => scalp(t.i + k));
      raster(t.uv, SIZE, SIZE, (x, y, l0, l1, l2) => {
        const onScalp = (sc[0] ? l0 : 0) + (sc[1] ? l1 : 0) + (sc[2] ? l2 : 0) > 0.5;
        const p = (y * SIZE + x) * 4;
        const [r, gg, b] = [head.data[p], head.data[p + 1], head.data[p + 2]];
        if (eye) {
          const { s, v: val } = hsv(r, gg, b);
          if (s < 0.25 && val > 0.45) headM[p + 2] = 255;
        } else if (!inside && !onScalp && isSkin(r, gg, b)) headM[p] = 255;
        if (lips) headM[p + 1] = 255;
      });
    } else if (t.mat === 0) {
      const hand = HANDS.test(t.bone);
      const forearm = FORE.test(t.bone);
      const limb = LIMB_SKIN.test(t.bone) || (!!a.shortSleeves && UPPER_ARM.test(t.bone));
      const tv = forearm || hand ? [0, 1, 2].map((k) => tAlong(t.i + k, side)) : null;
      raster(t.uv, SIZE, SIZE, (x, y, l0, l1, l2) => {
        const p = (y * SIZE + x) * 4;
        const [r, gg, b] = [body.data[p], body.data[p + 1], body.data[p + 2]];
        let skin = limb && isSkin(r, gg, b);
        if (a.bare && tv && !skin) {
          // arremangado: desde poco después del codo hasta la mano la tela pasa a piel
          const along = tv[0] * l0 + tv[1] * l1 + tv[2] * l2;
          // en el antebrazo, desde poco después del codo; en la mano, cualquier puño de tela
          if (hand ? along < 1.15 : along > 0.16) {
            // casi sin rastro del estampado de la tela: solo un leve sombreado
            const lum = (r + gg + b) / 3 / 128;
            const k = 0.93 + Math.max(-0.04, Math.min(0.04, (lum - 1) * 0.05));
            body.data[p] = skinRef[0] * k;
            body.data[p + 1] = skinRef[1] * k;
            body.data[p + 2] = skinRef[2] * k;
            bodyN.data[p] = 128;
            bodyN.data[p + 1] = 128;
            bodyN.data[p + 2] = 255;
            skin = true;
          }
        }
        if (skin) bodyM[p] = 255;
        if (hand) bodyM[p + 1] = 255;
      });
    }
  }

  const raw = (d, w = SIZE, h = SIZE) => sharp(Buffer.from(d.buffer, d.byteOffset, d.byteLength), { raw: { width: w, height: h, channels: 4 } });
  await raw(body.data).removeAlpha().webp({ quality: 86 }).toFile(path.join(out, "body.webp"));
  await raw(head.data).removeAlpha().webp({ quality: 88 }).toFile(path.join(out, "head.webp"));
  await raw(bodyN.data).removeAlpha().webp({ quality: 90 }).toFile(path.join(out, "body_n.webp"));
  await raw(headN.data).removeAlpha().webp({ quality: 90 }).toFile(path.join(out, "head_n.webp"));
  // máscaras suavizadas para que el tinte no tenga bordes duros
  await raw(bodyM).removeAlpha().resize(MASK, MASK).blur(1.2).png().toFile(path.join(out, "body_m.png"));
  await raw(headM).removeAlpha().resize(MASK, MASK).blur(1.2).png().toFile(path.join(out, "head_m.png"));
  const hair = tga(tex("_opacity_color.tga"));
  await sharp(Buffer.from(hair.data.buffer, hair.data.byteOffset, hair.data.byteLength), { raw: { width: hair.width, height: hair.height, channels: 4 } })
    .resize(1024, 512)
    .webp({ quality: 88, alphaQuality: 90 })
    .toFile(path.join(out, "hair.webp"));
  fs.copyFileSync(path.join(src, `${a.src}.fbx`), path.join(out, "model.fbx"));
  const kb = fs.readdirSync(out).reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0) / 1024;
  console.log(`${a.slug}: ${Math.round(kb)} KB · piel de referencia rgb(${skinRef.map(Math.round).join(",")})`);
}

const dir = process.argv[2];
if (!dir) {
  console.error("Uso: node scripts/prepare-patients.mjs <carpeta-rocketbox>");
  process.exit(1);
}
for (const a of AVATARS) await prepare(dir, a);
