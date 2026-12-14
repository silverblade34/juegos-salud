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

const SKULL = ["frontal", "occipital", "parietal-r", "parietal-l", "temporal-r", "temporal-l", "sphenoid", "ethmoid", "nasal-r", "nasal-l", "maxilla-r", "maxilla-l", "zygomatic-r", "zygomatic-l", "vomer", "palatine-r", "palatine-l", "lacrimal-r", "lacrimal-l", "mandible"];
await write("craneo", SKULL.map((s) => [s, s]), 0.3, 0.002);
const SINGLE = { mandible: 0.5, clavicle: 0.8, scapula: 0.15, humerus: 0.6, radius: 1, ulna: 1, hip: 1, sacrum: 0.35, femur: 0.7, patella: 1, tibia: 1, fibula: 1, talus: 1, calcaneus: 1, atlas: 1, axis: 1, c7: 1, t10: 0.7, l3: 0.6, rib6: 0.25, hyoid: 1 };
for (const [s, r] of Object.entries(SINGLE)) await write(s, [[s, s]], r, 0.001);
await write("esternon", [["manubrium", "manubrium"], ["sternum-body", "sternum-body"], ["xiphoid", "xiphoid"]], 0.35, 0.001);
