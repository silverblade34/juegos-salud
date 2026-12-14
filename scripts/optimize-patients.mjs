/**
 * Segundo paso del pipeline de pacientes (después de prepare-patients.mjs): deja los avatares
 * listos para celulares. No forma parte del build.
 *
 * Uso: node scripts/optimize-patients.mjs <carpeta-con-herramientas>
 *   La carpeta debe tener instalados (npm): @gltf-transform/core @gltf-transform/extensions
 *   @gltf-transform/functions meshoptimizer ktx2-encoder sharp
 *
 * En public/models/pacientes/<slug>/:
 *   model.fbx  → model.glb   geometría soldada (indexada) y comprimida con meshopt + cuantización
 *   *.webp     → *.ktx2      Basis ETC1S con mipmaps: se transcodifica al formato comprimido de
 *                            cada GPU (ASTC/ETC2/BC7), ~4× menos memoria de video que un webp
 * Las máscaras (*_m.png) quedan en PNG: son chicas y ETC1S mezclaría sus canales.
 * Las imágenes se guardan volteadas en vertical: las texturas comprimidas no se pueden voltear al
 * subirlas a la GPU (flipY) y los UV del modelo vienen de FBX.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const TOOLS = path.resolve(process.argv[2] ?? ".");
const require = createRequire(path.join(TOOLS, "x.js"));
/** Importa un paquete instalado en TOOLS (también los que solo exportan ESM) */
async function load(name) {
  try {
    return await import(require.resolve(name));
  } catch {
    const dir = path.join(TOOLS, "node_modules", name);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const pick = (e) => (typeof e === "string" ? e : e && (pick(e.node) ?? pick(e.import) ?? pick(e.default)));
    const entry = pick(pkg.exports?.["."] ?? pkg.exports) ?? pkg.module ?? pkg.main;
    return import(path.join(dir, entry));
  }
}
const sharp = (await load("sharp")).default;
const { encodeToKTX2 } = await load("ktx2-encoder");
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { dedup, weld, prune, meshopt } = await load("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = await load("meshoptimizer");

globalThis.self = globalThis;
globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }), createElement: () => ({ style: {}, getContext: () => null }) };
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((r) => {
      this.result = r;
      this.onloadend?.();
      this.onload?.({ target: this });
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((r) => {
      this.result = `data:${blob.type};base64,${Buffer.from(r).toString("base64")}`;
      this.onloadend?.();
      this.onload?.({ target: this });
    });
  }
};
const THREE = await import(path.join(ROOT, "node_modules/three/build/three.module.js"));
const { FBXLoader } = await import(path.join(ROOT, "node_modules/three/examples/jsm/loaders/FBXLoader.js"));
const { GLTFExporter } = await import(path.join(ROOT, "node_modules/three/examples/jsm/exporters/GLTFExporter.js"));
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
const quiet = console.warn;
console.warn = (...a) => (String(a[0]).startsWith("THREE.") ? undefined : quiet(...a));
const log = console.log;

const DIR = path.join(ROOT, "public/models/pacientes");
const imageDecoder = async (b) => {
  const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};

async function toKtx2(src, normal) {
  const png = await sharp(src).flip().png().toBuffer();
  // el log del codificador es muy verboso
  console.log = () => {};
  try {
    return await encodeToKTX2(new Uint8Array(png), {
      isUASTC: false,
      qualityLevel: normal ? 255 : 230,
      compressionLevel: 2,
      generateMipmap: true,
      isNormalMap: normal,
      isPerceptual: !normal,
      isSetKTX2SRGBTransferFunc: !normal,
      imageDecoder
    });
  } finally {
    console.log = log;
  }
}

async function toGlb(file) {
  const b = fs.readFileSync(file);
  const fbx = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
  // materiales vacíos con el nombre original: el juego pone los suyos según el nombre
  fbx.traverse((o) => {
    if (!o.isMesh) return;
    const mats = [].concat(o.material).map((m) => new THREE.MeshStandardMaterial({ name: m.name }));
    // los grupos del FBX vienen intercalados (cuerpo, cabeza, cuerpo…): se reordenan para que
    // quede un solo grupo por material, es decir, una llamada de dibujo por material
    const g = o.geometry;
    if (!g.index && g.groups.length > mats.length) {
      const order = [...g.groups].sort((a, b) => a.materialIndex - b.materialIndex);
      for (const name of Object.keys(g.attributes)) {
        const a = g.attributes[name];
        const out = new a.array.constructor(a.array.length);
        let at = 0;
        for (const gr of order) {
          out.set(a.array.subarray(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), at);
          at += gr.count * a.itemSize;
        }
        g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
      }
      g.clearGroups();
      let start = 0;
      for (let mi = 0; mi < mats.length; mi++) {
        const count = order.filter((gr) => gr.materialIndex === mi).reduce((s, gr) => s + gr.count, 0);
        g.addGroup(start, count, mi);
        start += count;
      }
    }
    o.material = Array.isArray(o.material) ? mats : mats[0];
  });
  const glb = await new GLTFExporter().parseAsync(fbx, { binary: true, onlyVisible: false });
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
  const doc = await io.readBinary(new Uint8Array(glb));
  // sin dedup de materiales (solo difieren en el nombre) y conservando los UV aunque no haya texturas
  await doc.transform(
    dedup({ propertyTypes: ["Accessor", "Mesh"] }),
    weld(),
    prune({ keepAttributes: true, keepLeaves: true }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" })
  );
  return io.writeBinary(doc);
}

const kb = (n) => `${Math.round(n / 1024)} KB`;
for (const slug of fs.readdirSync(DIR)) {
  const d = path.join(DIR, slug);
  if (!fs.statSync(d).isDirectory()) continue;
  let before = 0;
  let after = 0;
  const fbx = path.join(d, "model.fbx");
  if (fs.existsSync(fbx)) {
    const out = await toGlb(fbx);
    before += fs.statSync(fbx).size;
    fs.writeFileSync(path.join(d, "model.glb"), out);
    after += out.length;
    fs.rmSync(fbx);
  }
  for (const f of fs.readdirSync(d).filter((f) => f.endsWith(".webp"))) {
    const src = path.join(d, f);
    const out = await toKtx2(src, f.endsWith("_n.webp"));
    before += fs.statSync(src).size;
    fs.writeFileSync(src.replace(/\.webp$/, ".ktx2"), out);
    after += out.length;
    fs.rmSync(src);
  }
  log(`${slug}: ${kb(before)} → ${kb(after)}`);
}
