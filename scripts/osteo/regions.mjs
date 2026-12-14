// STL (BodyParts3D) -> GLB optimizado. Uso: node convert.mjs <stlDir> <outDir>
import fs from "fs";
import path from "path";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { weld, simplify, quantize, meshopt, dedup, prune, normals } from "@gltf-transform/functions";
import { MeshoptSimplifier, MeshoptEncoder } from "meshoptimizer";

const [stlDir, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

function readStl(file) {
  const b = fs.readFileSync(file);
  const n = b.readUInt32LE(80);
  const map = new Map();
  const pos = [];
  const idx = new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) {
    const o = 84 + t * 50 + 12;
    for (let v = 0; v < 3; v++) {
      const x = b.readFloatLE(o + v * 12), y = b.readFloatLE(o + v * 12 + 4), z = b.readFloatLE(o + v * 12 + 8);
      const k = `${Math.round(x * 1e3)},${Math.round(y * 1e3)},${Math.round(z * 1e3)}`;
      let i = map.get(k);
      if (i === undefined) { i = pos.length / 3; map.set(k, i); pos.push(x, y, z); }
      idx[t * 3 + v] = i;
    }
  }
  return { pos: new Float32Array(pos), idx, tris: n };
}

function addMesh(doc, buffer, scene, name, stl) {
  const p = doc.createAccessor().setType("VEC3").setArray(stl.pos).setBuffer(buffer);
  const i = doc.createAccessor().setType("SCALAR").setArray(stl.idx).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute("POSITION", p).setIndices(i);
  const mesh = doc.createMesh(name).addPrimitive(prim);
  scene.addChild(doc.createNode(name).setMesh(mesh));
}

async function write(name, parts, ratio, error) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  let tris = 0;
  for (const [nodeName, file] of parts) {
    const stl = readStl(path.join(stlDir, file + ".stl"));
    tris += stl.tris;
    addMesh(doc, buffer, scene, nodeName, stl);
  }
  await MeshoptSimplifier.ready;
  await MeshoptEncoder.ready;
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  await doc.transform(
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio, error }),

    dedup(),
    prune(),
    quantize({ quantizePosition: 14 }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" })
  );
  const out = path.join(outDir, name + ".glb");
  await new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).write(out, doc);
  let after = 0;
  for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives()) after += pr.getIndices().getCount() / 3;
  console.log(name.padEnd(12), String(tris).padStart(7), "->", String(after).padStart(6), "tris", (fs.statSync(out).size / 1024).toFixed(0) + " KB");
}


// Regiones armadas para el modo Explorar: cada hueso es una malla tocable con su nombre
const range = (p, a, b, f = (i) => `${p}${i}`) => Array.from({ length: b - a + 1 }, (_, k) => f(a + k));
const VERT = ["atlas", "axis", ...range("c", 3, 7), ...range("t", 1, 12), ...range("l", 1, 5)];
const file = (n) => ({ c7: "c7", "rib6-r": "rib6", "hip-r": "hip" })[n] ?? n;
const ribs = ["r", "l"].flatMap((s) => range("rib", 1, 12, (i) => `rib${i}-${s}`));
const HAND = ["scaphoid", "lunate", "triquetral", "pisiform", "trapezium", "trapezoid", "capitate", "hamate", ...range("mc", 1, 5), ...range("pp", 1, 5), ...range("mp", 2, 5), ...range("dp", 1, 5)];
const FOOT = ["talus", "calcaneus", "navicular", "cuboid", "cun-med", "cun-int", "cun-lat", ...range("mt", 1, 5), ...range("tpp", 1, 5), ...range("tmp", 2, 5), ...range("tdp", 1, 5)];
const REGIONS = {
  "columna-completa": [...VERT, "sacrum"],
  "torax-completo": [...range("t", 1, 12), ...ribs, "cart-r", "cart-l", "manubrium", "sternum-body", "xiphoid"],
  "pelvis-completa": ["l4", "l5", "sacrum", "hip-r", "hip-l"],
  "superior-completo": ["clavicle", "scapula", "humerus", "radius", "ulna", ...HAND],
  "inferior-completo": ["femur", "patella", "tibia", "fibula", ...FOOT]
};
const only = process.argv[4];
for (const [name, parts] of Object.entries(REGIONS)) if (!only || only === name) await write(name, parts.map((p) => [p, file(p)]), name === "torax-completo" ? 0.08 : 0.22, name === "torax-completo" ? 0.005 : 0.003);
