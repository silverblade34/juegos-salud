// Reglas anatómicas por hueso (ver landmarks.mjs). Huesos de miembro: derechos (x: 0 lateral, 1 medial).
// Impares: x 0 = derecha, 1 = izquierda; "lat" = hacia la derecha.
const M = (id, dir, box, extra = {}) => ({ id, mode: "max", dir, box, ...extra });
const C = (id, box, extra = {}) => ({ id, mode: "center", box, ...extra });
const S = (id, box, extra = {}) => ({ id, mode: "snap", box, ...extra });
const H = (id, axis, box, extra = {}) => ({ id, mode: "hole", axis, box, ...extra });
const MID = (id, a, b, off) => ({ id, mode: "mid", a, b, off });

const SKULL = ["frontal", "occipital", "parietal-r", "parietal-l", "temporal-r", "temporal-l", "sphenoid", "ethmoid", "nasal-r", "nasal-l", "maxilla-r", "maxilla-l", "zygomatic-r", "zygomatic-l", "vomer", "palatine-r", "palatine-l", "lacrimal-r", "lacrimal-l", "mandible"];

export default [
  {
    id: "craneo",
    files: SKULL,
    rules: [
      M("glabela", { ant: 1 }, { x: [0.45, 0.55] }, { mesh: "frontal" }),
      M("foramen-supraorbitario", { ant: 1, inf: 1 }, { x: [0.28, 0.34] }, { mesh: "frontal" }),
      M("foramen-infraorbitario", { ant: 1 }, { x: [0.35, 0.55], z: [0.55, 0.68] }, { mesh: "maxilla-r" }),
      M("espina-nasal-anterior", { ant: 1 }, { x: [0.85, 1], z: [0.2, 0.55] }, { mesh: "maxilla-r" }),
      M("apofisis-mastoides", { inf: 1, lat: 0.8 }, { y: [0.4, 1] }, { mesh: "temporal-r" }),
      H("conducto-auditivo-externo", "x", { x: [0, 0.3], y: [0.25, 0.75], z: [0.25, 0.65] }, { mesh: "temporal-r" }),
      M("arco-cigomatico", { post: 1 }, {}, { mesh: "zygomatic-r" }),
      M("apofisis-estiloides", { inf: 1 }, { x: [0.3, 0.6] }, { mesh: "temporal-r" }),
      { id: "pterion", mode: "junction", mesh: "sphenoid", box: { x: [0, 0.12] }, with: ["frontal", "parietal-r", "temporal-r"] },
      { id: "bregma", mode: "junction", mesh: "frontal", box: { z: [0.6, 1] }, with: ["parietal-r", "parietal-l"] },
      { id: "lambda", mode: "junction", mesh: "occipital", box: { z: [0.6, 1] }, with: ["parietal-r", "parietal-l"] },
      M("protuberancia-occipital-externa", { post: 1, inf: 0.25 }, { x: [0.45, 0.55] }, { mesh: "occipital" }),
      H("agujero-magno", "z", { x: [0.3, 0.7], z: [0, 0.3] }, { mesh: "occipital" }),
      M("condilo-occipital", { inf: 1 }, { x: [0, 0.45] }, { mesh: "occipital" }),
      M("_condilo-mandibula", { sup: 1 }, { x: [0, 0.3], y: [0.6, 1] }, { mesh: "mandible" }),
      { id: "fosa-mandibular", mode: "near", ref: "_condilo-mandibula", mesh: "temporal-r" },
      M("paladar-duro", { inf: 1 }, { x: [0.47, 0.53], y: [0.45, 0.75] }, { mesh: ["maxilla-r", "maxilla-l", "palatine-r", "palatine-l"], frame: "own" })
    ]
  },
  {
    id: "mandible",
    files: ["mandible"],
    rules: [
      M("condilo", { sup: 1 }, { x: [0, 0.3], y: [0.6, 1] }),
      M("coronoides", { sup: 1 }, { x: [0, 0.35], y: [0.3, 0.72] }),
      MID("escotadura", "condilo", "coronoides", [0, 0, -9]),
      M("rama", { lat: 1 }, { x: [0, 0.2], y: [0.65, 0.9], z: [0.35, 0.6] }),
      M("angulo", { inf: 1, post: 1 }, { x: [0, 0.3] }),
      M("cuerpo", { lat: 1 }, { y: [0.3, 0.5], z: [0, 0.45] }),
      M("foramen-mentoniano", { lat: 0.7, ant: 0.7 }, { x: [0.2, 0.3], y: [0.08, 0.3], z: [0.12, 0.3] }),
      M("protuberancia-mentoniana", { ant: 1, inf: 0.4 }, { x: [0.45, 0.55] }),
      M("agujero-mandibular", { med: 1 }, { x: [0, 0.3], y: [0.62, 0.8], z: [0.48, 0.65] }),
      M("porcion-alveolar", { sup: 1 }, { x: [0.42, 0.58] })
    ]
  },
  {
    id: "hyoid",
    files: ["hyoid"],
    rules: [
      M("cuerpo", { ant: 1 }, { x: [0.4, 0.6] }),
      M("asta-mayor", { post: 1 }, { x: [0, 0.3] }),
      M("asta-menor", { sup: 1 }, { x: [0.22, 0.42], y: [0, 0.45] })
    ]
  },
  {
    id: "atlas",
    files: ["atlas"],
    rules: [
      S("arco-anterior", { x: [0.36, 0.44], y: [0, 0.2] }),
      M("arco-posterior", { post: 1 }, {}),
      S("masa-lateral", { x: [0.12, 0.3], y: [0.3, 0.6] }),
      M("faceta-superior", { sup: 1 }, { x: [0.12, 0.35] }),
      H("agujero-transverso", "z", { x: [0, 0.2], y: [0.25, 0.75] }),
      M("tuberculo-anterior", { ant: 1 }, {})
    ]
  },
  {
    id: "axis",
    files: ["axis"],
    rules: [
      M("diente", { sup: 1 }, {}),
      M("cuerpo", { ant: 1 }, { z: [0, 0.45] }),
      M("espinosa", { post: 1 }, {}),
      M("faceta-superior", { sup: 1 }, { x: [0, 0.35] }),
      M("transversa", { lat: 1 }, {})
    ]
  },
  {
    id: "c7",
    files: ["c7"],
    rules: [
      M("cuerpo", { ant: 1 }, { x: [0.4, 0.6] }),
      M("espinosa", { post: 1 }, {}),
      H("agujero-vertebral", "z", { x: [0.3, 0.7], y: [0.12, 0.6] }),
      H("agujero-transverso", "z", { x: [0, 0.22], y: [0, 0.45] }),
      S("lamina", { x: [0.32, 0.42], y: [0.52, 0.62] }),
      M("articular-superior", { sup: 1 }, { x: [0, 0.35], y: [0.3, 0.6] })
    ]
  },
  {
    id: "t10",
    files: ["t10"],
    rules: [
      M("cuerpo", { ant: 1 }, { x: [0.4, 0.6] }),
      M("espinosa", { post: 1, inf: 0.5 }, {}),
      H("agujero-vertebral", "z", { x: [0.3, 0.7], y: [0.3, 0.7] }),
      M("transversa", { lat: 1, post: 0.3 }, { z: [0.4, 1] }),
      M("fosita-costal", { lat: 1, post: 0.3 }, { y: [0.1, 0.42], z: [0.55, 1] }),
      S("pediculo", { x: [0.22, 0.34], y: [0.38, 0.5] }),
      S("lamina", { x: [0.3, 0.42], y: [0.6, 0.72] })
    ]
  },
  {
    id: "l3",
    files: ["l3"],
    rules: [
      M("cuerpo", { ant: 1 }, { x: [0.4, 0.6] }),
      M("espinosa", { post: 1 }, {}),
      M("transversa", { lat: 1 }, {}),
      H("agujero-vertebral", "z", { x: [0.3, 0.7], y: [0.3, 0.75] }),
      M("articular-superior", { sup: 1 }, { x: [0.15, 0.4], y: [0.45, 1] }),
      S("pediculo", { x: [0.24, 0.36], y: [0.46, 0.56] }),
      S("lamina", { x: [0.32, 0.42], y: [0.66, 0.78] })
    ]
  },
  {
    id: "sacrum",
    files: ["sacrum"],
    rules: [
      M("promontorio", { ant: 1, sup: 0.5 }, { x: [0.4, 0.6], z: [0.75, 1] }),
      M("ala", { sup: 1 }, { x: [0, 0.25] }),
      M("agujeros-anteriores", { post: 1 }, { x: [0.26, 0.36], y: [0, 0.4], z: [0.55, 0.7] }),
      M("cresta-media", { post: 1 }, { x: [0.45, 0.55], z: [0.4, 0.7] }),
      H("hiato", "y", { x: [0.35, 0.65], y: [0.4, 1], z: [0.05, 0.3] }),
      M("superficie-auricular", { lat: 1 }, { z: [0.5, 0.85] }),
      M("vertice", { inf: 1 }, {})
    ]
  },
  {
    id: "esternon",
    files: ["manubrium", "sternum-body", "xiphoid"],
    rules: [
      M("manubrio", { ant: 1 }, { z: [0.8, 0.9] }),
      M("cuerpo", { ant: 1 }, { z: [0.4, 0.55] }),
      M("xifoides", { inf: 1 }, {}),
      M("escotadura-yugular", { sup: 1 }, { x: [0.46, 0.54] }),
      M("angulo-esternal", { ant: 1 }, { z: [0.66, 0.76] }),
      M("escotadura-clavicular", { lat: 1, sup: 1 }, { z: [0.85, 1] })
    ]
  },
  {
    id: "rib6",
    files: ["rib6"],
    rules: [
      M("cabeza", { med: 1, post: 0.3 }, {}),
      M("tuberculo", { post: 1, sup: 0.3 }, { x: [0.76, 0.92] }),
      MID("cuello", "cabeza", "tuberculo"),
      M("angulo", { post: 1 }, { x: [0.5, 0.72] }),
      M("extremo-anterior", { ant: 1 }, {})
    ]
  },
  {
    id: "clavicle",
    files: ["clavicle"],
    rules: [
      M("extremo-esternal", { med: 1 }, {}),
      M("extremo-acromial", { lat: 1 }, {}),
      M("tuberculo-conoideo", { inf: 1, post: 0.5 }, { x: [0.12, 0.3] }),
      M("cuerpo", { sup: 1 }, { x: [0.32, 0.42] })
    ]
  },
  {
    id: "scapula",
    files: ["scapula"],
    rules: [
      M("acromion", { lat: 0.7, sup: 0.5, post: 0.3 }, { z: [0.75, 1] }),
      M("coracoides", { ant: 1 }, {}),
      M("glenoidea", { lat: 1 }, { z: [0.55, 0.75] }),
      M("espina", { post: 1 }, { x: [0.3, 0.6], z: [0.7, 0.88] }),
      M("fosa-supraespinosa", { post: 1 }, { x: [0.45, 0.7], z: [0.86, 0.96] }),
      M("fosa-infraespinosa", { post: 1 }, { x: [0.4, 0.6], z: [0.35, 0.55] }),
      { id: "fosa-subescapular", mode: "near", ref: "fosa-infraespinosa", beyond: { ant: 1 }, box: { x: [0.35, 0.65], z: [0.35, 0.55] } },
      M("angulo-inferior", { inf: 1 }, {}),
      M("angulo-superior", { sup: 1, med: 1 }, { x: [0.6, 1] }),
      M("borde-medial", { med: 1 }, { z: [0.4, 0.6] }),
      M("borde-lateral", { lat: 1 }, { z: [0.25, 0.45] }),
      M("tuberculo-infraglenoideo", { lat: 1 }, { z: [0.5, 0.56] })
    ]
  },
  {
    id: "humerus",
    files: ["humerus"],
    rules: [
      M("cabeza", { med: 1, post: 0.5, sup: 0.4 }, { z: [0.86, 1] }),
      S("cuello-anatomico", { x: [0.55, 1], z: [0.87, 0.9] }),
      M("cuello-quirurgico", { ant: 1 }, { z: [0.79, 0.81] }),
      M("tuberculo-mayor", { lat: 1 }, { z: [0.85, 1] }),
      M("tuberculo-menor", { ant: 1 }, { z: [0.84, 0.95] }),
      M("surco-intertubercular", { ant: 1 }, { x: [0.2, 0.5], z: [0.8, 0.9] }),
      M("tuberosidad-deltoidea", { lat: 1 }, { z: [0.5, 0.62] }),
      M("surco-radial", { post: 1 }, { z: [0.5, 0.6] }),
      M("epicondilo-medial", { med: 1 }, { z: [0, 0.15] }),
      M("epicondilo-lateral", { lat: 1 }, { z: [0, 0.15] }),
      M("troclea", { inf: 1, ant: 0.3 }, { x: [0.5, 0.8] }),
      M("capitulo", { ant: 1, inf: 0.5 }, { x: [0, 0.45], z: [0, 0.08] }),
      C("fosa-olecraniana", { x: [0.4, 0.62], y: [0.6, 1], z: [0.06, 0.12] }),
      C("fosa-coronoidea", { x: [0.4, 0.7], y: [0, 0.5], z: [0.05, 0.15] })
    ]
  },
  {
    id: "radius",
    files: ["radius"],
    rules: [
      M("cabeza", { sup: 1 }, {}),
      S("cuello", { z: [0.9, 0.92] }),
      M("tuberosidad", { med: 1, ant: 0.4 }, { z: [0.78, 0.88] }),
      M("estiloides", { inf: 1, lat: 0.6 }, { z: [0, 0.1] }),
      M("escotadura-cubital", { med: 1 }, { z: [0, 0.08] }),
      M("tuberculo-dorsal", { post: 1 }, { z: [0.04, 0.12] }),
      M("carilla-carpiana", { inf: 1 }, { x: [0.4, 0.7] })
    ]
  },
  {
    id: "ulna",
    files: ["ulna"],
    rules: [
      M("olecranon", { sup: 1, post: 0.5 }, { z: [0.88, 1] }),
      M("coronoides", { ant: 1 }, { z: [0.84, 0.95] }),
      MID("escotadura-troclear", "olecranon", "coronoides"),
      M("escotadura-radial", { lat: 1 }, { z: [0.86, 0.93] }),
      M("tuberosidad", { ant: 1 }, { z: [0.78, 0.85] }),
      M("cabeza", { lat: 0.5, post: 0.5 }, { z: [0.03, 0.08] }),
      M("estiloides", { inf: 1 }, {})
    ]
  },
  {
    id: "hip",
    files: ["hip"],
    rules: [
      M("cresta-iliaca", { sup: 1 }, {}),
      M("eias", { ant: 1, sup: 0.4 }, { z: [0.6, 1] }),
      M("eiai", { ant: 1 }, { z: [0.45, 0.6] }),
      M("eips", { post: 1, sup: 0.3 }, { z: [0.55, 1] }),
      { id: "acetabulo", mode: "rim", dir: { lat: 1 }, box: { y: [0.2, 0.7], z: [0.12, 0.42] }, frac: 0.3 },
      H("agujero-obturador", "x", { z: [0.02, 0.36], y: [0, 0.7] }),
      M("tuberosidad-isquiatica", { inf: 1, post: 0.7 }, {}),
      M("espina-isquiatica", { post: 0.5, med: 1 }, { z: [0.28, 0.42], y: [0.5, 1] }),
      H("escotadura-ciatica-mayor", "x", { y: [0.55, 1], z: [0.35, 0.6] }, { enclosed: false, snap: true }),
      M("tuberculo-pubico", { ant: 1, med: 0.6, inf: 0.2 }, { z: [0, 0.3] }),
      M("cara-sinfisaria", { med: 1 }, { z: [0, 0.3] }),
      S("fosa-iliaca", { x: [0.4, 1], y: [0.15, 0.6], z: [0.65, 0.9] }),
      M("superficie-auricular", { med: 1 }, { y: [0.6, 1], z: [0.55, 0.75] }),
      M("linea-arcuata", { med: 1 }, { y: [0.3, 0.6], z: [0.45, 0.55] })
    ]
  },
  {
    id: "femur",
    files: ["femur"],
    rules: [
      M("cabeza", { med: 1, sup: 0.6 }, { z: [0.88, 1] }),
      M("fovea", { med: 1, post: 0.2, inf: 0.3 }, { x: [0.7, 1], z: [0.88, 1] }),
      C("cuello", { x: [0.45, 0.7], z: [0.88, 0.93] }),
      M("trocanter-mayor", { sup: 1 }, { x: [0, 0.35], z: [0.85, 1] }),
      M("trocanter-menor", { med: 0.6, post: 1 }, { z: [0.78, 0.86] }),
      M("linea-aspera", { post: 1 }, { z: [0.4, 0.6] }),
      M("condilo-medial", { inf: 1, post: 0.6 }, { x: [0.55, 1], z: [0, 0.12] }),
      M("condilo-lateral", { inf: 1, post: 0.6 }, { x: [0, 0.45], z: [0, 0.12] }),
      C("fosa-intercondilea", { x: [0.4, 0.6], y: [0.6, 1], z: [0, 0.06] }),
      M("epicondilo-medial", { med: 1 }, { z: [0.03, 0.15] }),
      M("epicondilo-lateral", { lat: 1 }, { z: [0.03, 0.15] }),
      M("tuberculo-aductor", { med: 1 }, { z: [0.12, 0.17] }),
      M("cara-patelar", { ant: 1 }, { x: [0.35, 0.65], z: [0.03, 0.1] })
    ]
  },
  {
    id: "patella",
    files: ["patella"],
    rules: [M("base", { sup: 1 }, {}), M("vertice", { inf: 1 }, {}), M("cara-articular", { post: 1 }, {})]
  },
  {
    id: "tibia",
    files: ["tibia"],
    rules: [
      M("condilo-medial", { med: 1 }, { z: [0.9, 1] }),
      M("condilo-lateral", { lat: 1 }, { z: [0.9, 1] }),
      M("eminencia-intercondilea", { sup: 1 }, { x: [0.4, 0.6], y: [0.3, 0.7] }),
      M("tuberosidad", { ant: 1 }, { z: [0.82, 0.9] }),
      M("borde-anterior", { ant: 1 }, { z: [0.45, 0.55] }),
      M("maleolo-medial", { inf: 1 }, { x: [0.65, 1] }),
      S("escotadura-peronea", { x: [0, 0.2], z: [0, 0.12] }),
      M("linea-soleo", { post: 1 }, { x: [0, 0.6], z: [0.72, 0.78] })
    ]
  },
  {
    id: "fibula",
    files: ["fibula"],
    rules: [
      M("cabeza", { sup: 1 }, {}),
      S("cuello", { z: [0.9, 0.93] }),
      M("maleolo-lateral", { lat: 1 }, { z: [0, 0.1] }),
      M("diafisis", { lat: 1 }, { z: [0.45, 0.55] })
    ]
  },
  {
    id: "talus",
    files: ["talus"],
    rules: [M("troclea", { sup: 1 }, {}), M("cabeza", { ant: 1 }, {}), MID("cuello", "troclea", "cabeza")]
  },
  {
    id: "calcaneus",
    files: ["calcaneus"],
    rules: [M("tuberosidad", { post: 1 }, {}), M("sustentaculo", { med: 1 }, { z: [0.5, 1] }), M("cara-cuboidea", { ant: 1 }, {})]
  }
];
