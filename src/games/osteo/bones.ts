import type { CareerId } from "@/core/content/schema";
import { LANDMARK_POS } from "./positions";

/**
 * Huesos y accidentes óseos de Osteo Cards.
 *
 * Mallas: BodyParts3D (c) 2008 Life Science Integrated Database Center, CC BY-SA 2.1 Japan.
 * Convertidas a GLB (meshopt) en public/models/huesos. Las coordenadas `pos` están en mm en el
 * sistema de BodyParts3D: +X = izquierda del paciente, -Y = anterior, +Z = superior.
 * Todos los huesos de los miembros son del lado DERECHO; el izquierdo se obtiene en espejo.
 */

export type RegionId = "craneo" | "columna" | "torax" | "superior" | "pelvis" | "inferior";
export type View = "ant" | "post" | "lat" | "med" | "sup" | "inf";
export type Level = 1 | 2 | 3;
export type V3 = [number, number, number];

export const REGIONS: { id: RegionId; label: string }[] = [
  { id: "craneo", label: "Cráneo y cara" },
  { id: "columna", label: "Columna" },
  { id: "torax", label: "Tórax" },
  { id: "superior", label: "Miembro superior" },
  { id: "pelvis", label: "Pelvis" },
  { id: "inferior", label: "Miembro inferior" }
];

/** Regiones que más pesan en cada carrera (las demás quedan fuera del filtro de carrera) */
export const CAREER_REGIONS: Partial<Record<CareerId, RegionId[]>> = {
  medicina: ["craneo", "columna", "torax", "superior", "pelvis", "inferior"],
  enfermeria: ["craneo", "columna", "torax", "superior", "pelvis", "inferior"],
  "terapia-fisica": ["columna", "torax", "superior", "pelvis", "inferior"],
  odontologia: ["craneo"],
  obstetricia: ["pelvis", "columna", "inferior"],
  "tecnologia-medica": ["craneo", "columna", "torax", "superior", "pelvis", "inferior"],
  veterinaria: ["craneo", "columna", "superior", "pelvis", "inferior"],
  biologia: ["craneo", "columna", "torax", "superior", "pelvis", "inferior"]
};

export interface Landmark {
  id: string;
  name: string;
  level: Level;
  /** Vista desde la que se ve bien */
  view: View;
  /** Qué es / para qué sirve (inserciones, relaciones, clínica) */
  info: string;
  pos?: V3;
}

export interface BoneDef {
  id: string;
  name: string;
  region: RegionId;
  /** Archivo GLB en /models/huesos */
  file: string;
  /** Hueso par: se puede preguntar el lado */
  paired: boolean;
  level: Level;
  info: string;
  /** Vista inicial */
  view: View;
  landmarks: Landmark[];
}

/** Huesos del cráneo armado (cada uno es una malla tocable dentro de craneo.glb) */
export interface SkullPart {
  mesh: string;
  name: string;
  level: Level;
  view: View;
  info: string;
}

export const SKULL_PARTS: SkullPart[] = [
  { mesh: "frontal", name: "Frontal", level: 1, view: "ant", info: "Forma la frente y el techo de las órbitas. Contiene los senos frontales." },
  { mesh: "parietal-r", name: "Parietal derecho", level: 1, view: "lat", info: "Par. Forma la mayor parte de la bóveda y las paredes laterales del cráneo." },
  { mesh: "parietal-l", name: "Parietal izquierdo", level: 1, view: "lat", info: "Par. Se une a su homólogo en la sutura sagital." },
  { mesh: "temporal-r", name: "Temporal derecho", level: 1, view: "lat", info: "Aloja el oído medio e interno. Tiene la apófisis mastoides, la estiloides y la fosa mandibular." },
  { mesh: "temporal-l", name: "Temporal izquierdo", level: 1, view: "lat", info: "Par. Su porción petrosa protege el oído interno." },
  { mesh: "occipital", name: "Occipital", level: 1, view: "post", info: "Forma la nuca y la base posterior del cráneo. Tiene el agujero magno y los cóndilos occipitales." },
  { mesh: "sphenoid", name: "Esfenoides", level: 2, view: "lat", info: "Hueso en forma de mariposa en el centro de la base. Su silla turca aloja la hipófisis." },
  { mesh: "ethmoid", name: "Etmoides", level: 3, view: "ant", info: "Entre las órbitas. Su lámina cribosa deja pasar los filetes del nervio olfatorio." },
  { mesh: "nasal-r", name: "Nasal", level: 2, view: "ant", info: "Par. Forman el dorso óseo de la nariz." },
  { mesh: "nasal-l", name: "Nasal", level: 2, view: "ant", info: "Par. Forman el dorso óseo de la nariz." },
  { mesh: "maxilla-r", name: "Maxilar", level: 1, view: "ant", info: "Par. Lleva los dientes superiores, forma el piso de la órbita y contiene el seno maxilar." },
  { mesh: "maxilla-l", name: "Maxilar", level: 1, view: "ant", info: "Par. Sus apófisis palatinas forman la parte anterior del paladar duro." },
  { mesh: "zygomatic-r", name: "Cigomático", level: 1, view: "ant", info: "Par. El pómulo. Forma parte del arco cigomático y de la pared lateral de la órbita." },
  { mesh: "zygomatic-l", name: "Cigomático", level: 1, view: "ant", info: "Par. El pómulo. Forma parte del arco cigomático y de la pared lateral de la órbita." },
  { mesh: "vomer", name: "Vómer", level: 3, view: "inf", info: "Lámina impar que forma la parte posteroinferior del tabique nasal." },
  { mesh: "palatine-r", name: "Palatino", level: 3, view: "inf", info: "Par. Su lámina horizontal forma la parte posterior del paladar duro." },
  { mesh: "palatine-l", name: "Palatino", level: 3, view: "inf", info: "Par. Su lámina horizontal forma la parte posterior del paladar duro." },
  { mesh: "lacrimal-r", name: "Lagrimal", level: 3, view: "ant", info: "Par. El hueso más pequeño de la cara, en la pared medial de la órbita (fosa del saco lagrimal)." },
  { mesh: "lacrimal-l", name: "Lagrimal", level: 3, view: "ant", info: "Par. El hueso más pequeño de la cara, en la pared medial de la órbita (fosa del saco lagrimal)." },
  { mesh: "mandible", name: "Mandíbula", level: 1, view: "ant", info: "Único hueso móvil del cráneo. Se articula con el temporal en la ATM." }
];

const L = (id: string, name: string, level: Level, view: View, info: string): Landmark => ({ id, name, level, view, info });

export const BONES: BoneDef[] = [
  /* ------------------------------------------------------------------ cráneo */
  {
    id: "craneo",
    name: "Cráneo",
    region: "craneo",
    file: "craneo",
    paired: false,
    level: 1,
    view: "ant",
    info: "Neurocráneo (8 huesos) y viscerocráneo (14 huesos) unidos por suturas, salvo la mandíbula.",
    landmarks: [
      L("glabela", "Glabela", 2, "ant", "Relieve liso del frontal entre las cejas. Referencia para medir el perímetro cefálico."),
      L("foramen-supraorbitario", "Foramen supraorbitario", 2, "ant", "Paso del nervio y vasos supraorbitarios (rama del V1). Punto de presión en la exploración."),
      L("foramen-infraorbitario", "Foramen infraorbitario", 2, "ant", "Salida del nervio infraorbitario (V2). Sitio de bloqueo anestésico en odontología."),
      L("espina-nasal-anterior", "Espina nasal anterior", 3, "ant", "Saliente del maxilar en la base de la abertura piriforme. Punto cefalométrico."),
      L("apofisis-mastoides", "Apófisis mastoides", 1, "lat", "Del temporal. Inserta el esternocleidomastoideo. Contiene celdillas aéreas (mastoiditis)."),
      L("conducto-auditivo-externo", "Conducto auditivo externo", 1, "lat", "Orificio del temporal que conduce al tímpano."),
      L("arco-cigomatico", "Arco cigomático", 1, "lat", "Puente entre el temporal y el cigomático. Origen del músculo masetero."),
      L("apofisis-estiloides", "Apófisis estiloides", 3, "inf", "Espina del temporal donde se insertan músculos y ligamentos del aparato estilohioideo."),
      L("pterion", "Pterion", 3, "lat", "Unión de frontal, parietal, temporal y esfenoides. Por dentro pasa la arteria meníngea media (hematoma epidural)."),
      L("bregma", "Bregma", 2, "sup", "Cruce de las suturas coronal y sagital. En el recién nacido es la fontanela anterior."),
      L("lambda", "Lambda", 2, "post", "Cruce de las suturas sagital y lambdoidea. Fontanela posterior del recién nacido."),
      L("protuberancia-occipital-externa", "Protuberancia occipital externa", 2, "post", "Relieve palpable en la nuca (inion). Inserta el ligamento nucal y el trapecio."),
      L("agujero-magno", "Agujero magno", 1, "inf", "Comunica el cráneo con el conducto vertebral: paso del bulbo raquídeo y las arterias vertebrales."),
      L("condilo-occipital", "Cóndilo occipital", 2, "inf", "Superficies que se articulan con el atlas (articulación atlantooccipital)."),
      L("fosa-mandibular", "Fosa mandibular", 3, "inf", "Depresión del temporal que recibe el cóndilo de la mandíbula (ATM)."),
      L("paladar-duro", "Paladar duro", 2, "inf", "Formado por las apófisis palatinas del maxilar y las láminas horizontales de los palatinos.")
    ]
  },
  {
    id: "mandible",
    name: "Mandíbula",
    region: "craneo",
    file: "mandible",
    paired: false,
    level: 1,
    view: "lat",
    info: "Hueso impar y móvil que lleva los dientes inferiores. Se articula con el temporal en la ATM.",
    landmarks: [
      L("condilo", "Cóndilo (cabeza) de la mandíbula", 1, "lat", "Se articula con la fosa mandibular del temporal (ATM)."),
      L("coronoides", "Apófisis coronoides", 1, "lat", "Inserta el músculo temporal."),
      L("escotadura", "Escotadura mandibular", 2, "lat", "Entre el cóndilo y la coronoides. Paso de los vasos y nervio maseterinos."),
      L("rama", "Rama de la mandíbula", 1, "lat", "Porción vertical. Su cara lateral inserta el masetero."),
      L("angulo", "Ángulo de la mandíbula (gonion)", 1, "lat", "Unión de rama y cuerpo. Punto palpable y cefalométrico."),
      L("cuerpo", "Cuerpo de la mandíbula", 1, "lat", "Porción horizontal con la porción alveolar."),
      L("foramen-mentoniano", "Foramen mentoniano", 2, "ant", "Bajo el segundo premolar. Sale el nervio mentoniano (bloqueo anestésico)."),
      L("protuberancia-mentoniana", "Protuberancia mentoniana", 2, "ant", "Relieve triangular del mentón."),
      L("agujero-mandibular", "Agujero mandibular", 3, "med", "En la cara medial de la rama. Entra el nervio alveolar inferior (bloqueo del dentario inferior)."),
      L("porcion-alveolar", "Porción alveolar", 2, "ant", "Borde superior con los alvéolos dentarios.")
    ]
  },
  {
    id: "hyoid",
    name: "Hioides",
    region: "craneo",
    file: "hyoid",
    paired: false,
    level: 2,
    view: "ant",
    info: "Único hueso que no se articula con otro. Sostiene la lengua y se fractura en la estrangulación.",
    landmarks: [
      L("cuerpo", "Cuerpo del hioides", 2, "ant", "Porción central, palpable sobre el cartílago tiroides."),
      L("asta-mayor", "Asta mayor", 2, "sup", "Prolongación posterior. Inserta el constrictor medio de la faringe y el hiogloso."),
      L("asta-menor", "Asta menor", 3, "sup", "Pequeña proyección donde se fija el ligamento estilohioideo.")
    ]
  },
  /* ----------------------------------------------------------------- columna */
  {
    id: "atlas",
    name: "Atlas (C1)",
    region: "columna",
    file: "atlas",
    paired: false,
    level: 1,
    view: "sup",
    info: "Primera vértebra cervical. No tiene cuerpo ni apófisis espinosa; sostiene el cráneo.",
    landmarks: [
      L("arco-anterior", "Arco anterior", 1, "sup", "Su cara posterior se articula con el diente del axis."),
      L("arco-posterior", "Arco posterior", 1, "sup", "Por su cara superior pasa la arteria vertebral."),
      L("masa-lateral", "Masa lateral", 2, "sup", "Porción gruesa que soporta el peso del cráneo."),
      L("faceta-superior", "Carilla articular superior", 2, "sup", "Cóncava, recibe los cóndilos occipitales (movimiento del «sí»)."),
      L("agujero-transverso", "Agujero transverso", 2, "sup", "Paso de la arteria vertebral."),
      L("tuberculo-anterior", "Tubérculo anterior", 3, "ant", "Inserta el músculo largo del cuello.")
    ]
  },
  {
    id: "axis",
    name: "Axis (C2)",
    region: "columna",
    file: "axis",
    paired: false,
    level: 1,
    view: "lat",
    info: "Segunda vértebra cervical. Su diente sirve de pivote para la rotación de la cabeza (el «no»).",
    landmarks: [
      L("diente", "Diente (apófisis odontoides)", 1, "ant", "Pivote sobre el que gira el atlas. Se fractura en traumatismos cervicales altos."),
      L("cuerpo", "Cuerpo del axis", 1, "ant", "Porción anterior bajo el diente."),
      L("espinosa", "Apófisis espinosa", 1, "post", "Grande y bífida; primera espinosa palpable bajo el occipital."),
      L("faceta-superior", "Carilla articular superior", 2, "sup", "Se articula con la masa lateral del atlas."),
      L("transversa", "Apófisis transversa", 2, "ant", "Con agujero transverso para la arteria vertebral.")
    ]
  },
  {
    id: "c7",
    name: "Séptima vértebra cervical (C7)",
    region: "columna",
    file: "c7",
    paired: false,
    level: 2,
    view: "sup",
    info: "Vértebra prominente: su espinosa larga y no bífida es la referencia palpable de la base del cuello.",
    landmarks: [
      L("cuerpo", "Cuerpo vertebral", 1, "sup", "Pequeño y ancho, típico de vértebra cervical."),
      L("espinosa", "Apófisis espinosa", 1, "sup", "Larga y no bífida: la vértebra prominente."),
      L("agujero-vertebral", "Agujero vertebral", 1, "sup", "Triangular. Por él pasa la médula espinal."),
      L("agujero-transverso", "Agujero transverso", 2, "sup", "En C7 suele ser pequeño y no lo atraviesa la arteria vertebral."),
      L("lamina", "Lámina", 2, "sup", "Une el pedículo con la espinosa. Se reseca en la laminectomía."),
      L("articular-superior", "Apófisis articular superior", 2, "lat", "Forma la articulación cigapofisaria con C6.")
    ]
  },
  {
    id: "t10",
    name: "Vértebra torácica (T10)",
    region: "columna",
    file: "t10",
    paired: false,
    level: 2,
    view: "sup",
    info: "Vértebra torácica: cuerpo en forma de corazón, espinosa larga e inclinada y fositas costales.",
    landmarks: [
      L("cuerpo", "Cuerpo vertebral", 1, "sup", "En forma de corazón."),
      L("espinosa", "Apófisis espinosa", 1, "lat", "Larga y dirigida hacia abajo, se superpone a la de la vértebra inferior."),
      L("agujero-vertebral", "Agujero vertebral", 1, "sup", "Circular y pequeño."),
      L("transversa", "Apófisis transversa", 2, "sup", "Su fosita costal recibe el tubérculo de la costilla."),
      L("fosita-costal", "Fosita costal del cuerpo", 3, "lat", "Carilla para la cabeza de la costilla: rasgo exclusivo de las vértebras torácicas."),
      L("pediculo", "Pedículo", 2, "lat", "Une el cuerpo con el arco. Delimita el agujero intervertebral."),
      L("lamina", "Lámina", 2, "post", "Parte del arco vertebral entre la transversa y la espinosa.")
    ]
  },
  {
    id: "l3",
    name: "Vértebra lumbar (L3)",
    region: "columna",
    file: "l3",
    paired: false,
    level: 1,
    view: "sup",
    info: "Vértebra lumbar: cuerpo grande y reniforme, espinosa corta y cuadrangular.",
    landmarks: [
      L("cuerpo", "Cuerpo vertebral", 1, "sup", "Grande y reniforme, soporta la carga del tronco."),
      L("espinosa", "Apófisis espinosa", 1, "sup", "Corta, ancha y horizontal: deja espacio para la punción lumbar."),
      L("transversa", "Apófisis transversa (costal)", 1, "sup", "Larga y delgada. Inserta el cuadrado lumbar."),
      L("agujero-vertebral", "Agujero vertebral", 1, "sup", "Triangular. A este nivel contiene la cola de caballo."),
      L("articular-superior", "Apófisis articular superior", 2, "post", "Carillas orientadas hacia medial: limitan la rotación lumbar."),
      L("pediculo", "Pedículo", 2, "lat", "Vía de entrada de los tornillos transpediculares."),
      L("lamina", "Lámina", 2, "post", "Se reseca en la laminectomía para descomprimir.")
    ]
  },
  {
    id: "sacrum",
    name: "Sacro",
    region: "pelvis",
    file: "sacrum",
    paired: false,
    level: 1,
    view: "ant",
    info: "Cinco vértebras fusionadas. Cierra la pelvis por detrás y transmite el peso a los coxales.",
    landmarks: [
      L("promontorio", "Promontorio", 1, "ant", "Borde anterior de S1. Límite del estrecho superior: referencia en obstetricia (conjugado obstétrico)."),
      L("ala", "Ala del sacro", 2, "ant", "Porción lateral de S1. Base de la articulación sacroilíaca."),
      L("agujeros-anteriores", "Agujeros sacros anteriores", 2, "ant", "Salida de los ramos anteriores de los nervios sacros (plexo sacro)."),
      L("cresta-media", "Cresta sacra media", 2, "post", "Restos fusionados de las espinosas."),
      L("hiato", "Hiato sacro", 3, "post", "Abertura inferior del conducto sacro: vía de la anestesia caudal."),
      L("superficie-auricular", "Superficie auricular", 3, "lat", "Carilla en forma de oreja que se articula con el ilion."),
      L("vertice", "Vértice (ápice)", 2, "ant", "Extremo inferior, se articula con el cóccix.")
    ]
  },
  /* ------------------------------------------------------------------- tórax */
  {
    id: "esternon",
    name: "Esternón",
    region: "torax",
    file: "esternon",
    paired: false,
    level: 1,
    view: "ant",
    info: "Hueso plano del centro del tórax: manubrio, cuerpo y apófisis xifoides.",
    landmarks: [
      L("manubrio", "Manubrio", 1, "ant", "Porción superior; se articula con clavículas y primeras costillas."),
      L("cuerpo", "Cuerpo del esternón", 1, "ant", "Porción media. Zona de compresión en la RCP (mitad inferior)."),
      L("xifoides", "Apófisis xifoides", 1, "ant", "Extremo inferior cartilaginoso u osificado. Evitarla al comprimir en la RCP."),
      L("escotadura-yugular", "Escotadura yugular", 1, "ant", "Borde superior del manubrio, palpable en la base del cuello."),
      L("angulo-esternal", "Ángulo esternal (de Louis)", 2, "ant", "Unión manubrio-cuerpo a la altura de la 2.ª costilla: referencia para contar costillas."),
      L("escotadura-clavicular", "Escotadura clavicular", 2, "ant", "Carilla para el extremo esternal de la clavícula.")
    ]
  },
  {
    id: "rib6",
    name: "Costilla (6.ª)",
    region: "torax",
    file: "rib6",
    paired: true,
    level: 2,
    view: "post",
    info: "Costilla verdadera típica: cabeza, cuello, tubérculo, ángulo y cuerpo con surco costal.",
    landmarks: [
      L("cabeza", "Cabeza de la costilla", 2, "post", "Se articula con los cuerpos vertebrales."),
      L("cuello", "Cuello", 2, "post", "Entre la cabeza y el tubérculo."),
      L("tuberculo", "Tubérculo", 2, "post", "Se articula con la apófisis transversa."),
      L("angulo", "Ángulo costal", 3, "post", "Punto de mayor curvatura y de mayor fragilidad (fracturas)."),
      L("extremo-anterior", "Extremo anterior (esternal)", 2, "ant", "Se une al cartílago costal.")
    ]
  },
  /* --------------------------------------------------------- miembro superior */
  {
    id: "clavicle",
    name: "Clavícula",
    region: "superior",
    file: "clavicle",
    paired: true,
    level: 1,
    view: "sup",
    info: "Hueso en S que une el esternón con la escápula. Es el hueso que más se fractura en caídas.",
    landmarks: [
      L("extremo-esternal", "Extremo esternal", 1, "sup", "Grueso; se articula con el manubrio (articulación esternoclavicular)."),
      L("extremo-acromial", "Extremo acromial", 1, "sup", "Aplanado; se articula con el acromion."),
      L("tuberculo-conoideo", "Tubérculo conoideo", 3, "inf", "Inserta el ligamento conoideo (coracoclavicular)."),
      L("cuerpo", "Cuerpo (diáfisis)", 1, "sup", "Su unión entre tercio medio y lateral es el sitio típico de fractura.")
    ]
  },
  {
    id: "scapula",
    name: "Escápula",
    region: "superior",
    file: "scapula",
    paired: true,
    level: 1,
    view: "post",
    info: "Hueso plano triangular del dorso. Une el miembro superior al tronco y aloja el manguito rotador.",
    landmarks: [
      L("acromion", "Acromion", 1, "post", "Extremo lateral de la espina, punto más alto del hombro."),
      L("coracoides", "Apófisis coracoides", 1, "ant", "Inserta el pectoral menor, el coracobraquial y la cabeza corta del bíceps."),
      L("glenoidea", "Cavidad glenoidea", 1, "lat", "Recibe la cabeza del húmero (articulación del hombro)."),
      L("espina", "Espina de la escápula", 1, "post", "Cresta que divide la cara posterior. Inserta trapecio y deltoides."),
      L("fosa-supraespinosa", "Fosa supraespinosa", 2, "post", "Origen del músculo supraespinoso."),
      L("fosa-infraespinosa", "Fosa infraespinosa", 2, "post", "Origen del músculo infraespinoso."),
      L("fosa-subescapular", "Fosa subescapular", 2, "ant", "Cara anterior: origen del subescapular."),
      L("angulo-inferior", "Ángulo inferior", 1, "post", "Referencia a la altura de T7."),
      L("angulo-superior", "Ángulo superior", 2, "post", "Inserta el elevador de la escápula."),
      L("borde-medial", "Borde medial (vertebral)", 2, "post", "Inserta los romboides y el serrato anterior."),
      L("borde-lateral", "Borde lateral (axilar)", 2, "post", "Origen del redondo menor y redondo mayor."),
      L("tuberculo-infraglenoideo", "Tubérculo infraglenoideo", 3, "lat", "Origen de la cabeza larga del tríceps.")
    ]
  },
  {
    id: "humerus",
    name: "Húmero",
    region: "superior",
    file: "humerus",
    paired: true,
    level: 1,
    view: "ant",
    info: "Hueso largo del brazo. Se articula con la escápula arriba y con el radio y el cúbito abajo.",
    landmarks: [
      L("cabeza", "Cabeza del húmero", 1, "ant", "Semiesférica, se articula con la cavidad glenoidea."),
      L("cuello-anatomico", "Cuello anatómico", 2, "ant", "Surco que rodea la cabeza; inserción de la cápsula articular."),
      L("cuello-quirurgico", "Cuello quirúrgico", 1, "ant", "Sitio frecuente de fractura; se relaciona con el nervio axilar."),
      L("tuberculo-mayor", "Tubérculo mayor (troquíter)", 1, "ant", "Inserta supraespinoso, infraespinoso y redondo menor."),
      L("tuberculo-menor", "Tubérculo menor (troquín)", 2, "ant", "Inserta el subescapular."),
      L("surco-intertubercular", "Surco intertubercular (bicipital)", 2, "ant", "Por él corre el tendón de la cabeza larga del bíceps."),
      L("tuberosidad-deltoidea", "Tuberosidad deltoidea", 2, "lat", "Inserción del deltoides."),
      L("surco-radial", "Surco del nervio radial", 3, "post", "El nervio radial rodea aquí la diáfisis: se lesiona en fracturas de la diáfisis."),
      L("epicondilo-medial", "Epicóndilo medial (epitróclea)", 1, "ant", "Origen de los flexores del antebrazo. Detrás pasa el nervio cubital."),
      L("epicondilo-lateral", "Epicóndilo lateral", 1, "ant", "Origen de los extensores (epicondilitis o «codo de tenista»)."),
      L("troclea", "Tróclea", 2, "ant", "Polea que se articula con la escotadura troclear del cúbito."),
      L("capitulo", "Capítulo (cóndilo humeral)", 2, "ant", "Superficie redondeada que se articula con la cabeza del radio."),
      L("fosa-olecraniana", "Fosa olecraniana", 2, "post", "Recibe el olécranon en la extensión del codo."),
      L("fosa-coronoidea", "Fosa coronoidea", 3, "ant", "Recibe la apófisis coronoides del cúbito en la flexión.")
    ]
  },
  {
    id: "radius",
    name: "Radio",
    region: "superior",
    file: "radius",
    paired: true,
    level: 1,
    view: "ant",
    info: "Hueso lateral del antebrazo. Gira alrededor del cúbito en la pronosupinación.",
    landmarks: [
      L("cabeza", "Cabeza del radio", 1, "ant", "Disco que gira contra el capítulo y la escotadura radial del cúbito."),
      L("cuello", "Cuello del radio", 2, "ant", "Bajo la cabeza; rodeado por el ligamento anular."),
      L("tuberosidad", "Tuberosidad del radio", 1, "ant", "Inserción del bíceps braquial."),
      L("estiloides", "Apófisis estiloides del radio", 1, "lat", "Palpable en la muñeca. Inserta el braquiorradial."),
      L("escotadura-cubital", "Escotadura cubital", 3, "med", "Se articula con la cabeza del cúbito (radiocubital distal)."),
      L("tuberculo-dorsal", "Tubérculo dorsal (de Lister)", 3, "post", "Polea del tendón del extensor largo del pulgar."),
      L("carilla-carpiana", "Superficie articular carpiana", 2, "inf", "Se articula con el escafoides y el semilunar. Zona de la fractura de Colles.")
    ]
  },
  {
    id: "ulna",
    name: "Cúbito (ulna)",
    region: "superior",
    file: "ulna",
    paired: true,
    level: 1,
    view: "lat",
    info: "Hueso medial del antebrazo. Forma con el húmero la bisagra del codo.",
    landmarks: [
      L("olecranon", "Olécranon", 1, "post", "Punta del codo. Inserta el tríceps braquial."),
      L("coronoides", "Apófisis coronoides", 1, "lat", "Borde anterior de la escotadura troclear. Inserta el braquial."),
      L("escotadura-troclear", "Escotadura troclear", 1, "lat", "Semiluna que abraza la tróclea humeral."),
      L("escotadura-radial", "Escotadura radial", 2, "lat", "Carilla para la cabeza del radio (radiocubital proximal)."),
      L("tuberosidad", "Tuberosidad del cúbito", 3, "ant", "Inserción del músculo braquial."),
      L("cabeza", "Cabeza del cúbito", 2, "post", "Extremo distal, palpable en el dorso de la muñeca."),
      L("estiloides", "Apófisis estiloides del cúbito", 2, "post", "Pequeña punta distal; queda más alta que la del radio.")
    ]
  },
  /* ------------------------------------------------------------------ pelvis */
  {
    id: "hip",
    name: "Coxal",
    region: "pelvis",
    file: "hip",
    paired: true,
    level: 1,
    view: "lat",
    info: "Fusión de ilion, isquion y pubis en el acetábulo. Une el miembro inferior al sacro.",
    landmarks: [
      L("cresta-iliaca", "Cresta ilíaca", 1, "lat", "Borde superior del ilion. Su punto más alto marca L4 (punción lumbar)."),
      L("eias", "Espina ilíaca anterosuperior", 1, "ant", "Origen del sartorio y del ligamento inguinal. Punto palpable clave."),
      L("eiai", "Espina ilíaca anteroinferior", 2, "lat", "Origen del recto femoral."),
      L("eips", "Espina ilíaca posterosuperior", 2, "post", "Bajo los hoyuelos de Venus, a la altura de S2."),
      L("acetabulo", "Acetábulo", 1, "lat", "Cavidad que recibe la cabeza del fémur."),
      L("agujero-obturador", "Agujero obturador", 1, "lat", "Cerrado por la membrana obturatriz; paso del nervio obturador."),
      L("tuberosidad-isquiatica", "Tuberosidad isquiática", 1, "post", "Hueso en el que nos sentamos. Origen de los isquiotibiales."),
      L("espina-isquiatica", "Espina isquiática", 2, "med", "Referencia obstétrica del estrecho medio y del bloqueo pudendo."),
      L("escotadura-ciatica-mayor", "Escotadura ciática mayor", 2, "lat", "Paso del nervio ciático y del piriforme."),
      L("tuberculo-pubico", "Tubérculo del pubis", 2, "ant", "Inserción medial del ligamento inguinal."),
      L("cara-sinfisaria", "Cara sinfisaria", 2, "med", "Se une al pubis opuesto en la sínfisis del pubis."),
      L("fosa-iliaca", "Fosa ilíaca", 2, "med", "Cara interna del ilion: origen del músculo ilíaco."),
      L("superficie-auricular", "Superficie auricular", 3, "med", "Se articula con el sacro (sacroilíaca)."),
      L("linea-arcuata", "Línea arcuata", 3, "med", "Forma parte del estrecho superior de la pelvis.")
    ]
  },
  /* --------------------------------------------------------- miembro inferior */
  {
    id: "femur",
    name: "Fémur",
    region: "inferior",
    file: "femur",
    paired: true,
    level: 1,
    view: "ant",
    info: "El hueso más largo y resistente del cuerpo. Se articula con el coxal, la tibia y la rótula.",
    landmarks: [
      L("cabeza", "Cabeza del fémur", 1, "ant", "Se aloja en el acetábulo. Irrigada por las arterias circunflejas (necrosis en fracturas del cuello)."),
      L("fovea", "Fóvea de la cabeza", 3, "med", "Inserción del ligamento redondo."),
      L("cuello", "Cuello del fémur", 1, "ant", "Fractura típica del adulto mayor con osteoporosis."),
      L("trocanter-mayor", "Trocánter mayor", 1, "ant", "Inserta los glúteos medio y menor. Palpable en la cadera."),
      L("trocanter-menor", "Trocánter menor", 1, "post", "Inserción del iliopsoas."),
      L("linea-aspera", "Línea áspera", 2, "post", "Cresta posterior de la diáfisis: inserta aductores y vasto medial y lateral."),
      L("condilo-medial", "Cóndilo medial", 1, "post", "Se articula con el cóndilo medial de la tibia."),
      L("condilo-lateral", "Cóndilo lateral", 1, "post", "Se articula con el cóndilo lateral de la tibia."),
      L("fosa-intercondilea", "Fosa intercondílea", 2, "post", "Aloja los ligamentos cruzados."),
      L("epicondilo-medial", "Epicóndilo medial", 2, "ant", "Inserta el ligamento colateral medial."),
      L("epicondilo-lateral", "Epicóndilo lateral", 2, "ant", "Inserta el ligamento colateral lateral."),
      L("tuberculo-aductor", "Tubérculo del aductor", 3, "med", "Inserción del aductor mayor."),
      L("cara-patelar", "Cara patelar", 2, "ant", "Surco anterior donde se desliza la rótula.")
    ]
  },
  {
    id: "patella",
    name: "Rótula (patela)",
    region: "inferior",
    file: "patella",
    paired: true,
    level: 1,
    view: "ant",
    info: "El sesamoideo más grande. Está dentro del tendón del cuádriceps y mejora su palanca.",
    landmarks: [
      L("base", "Base", 1, "ant", "Borde superior: inserta el tendón del cuádriceps."),
      L("vertice", "Vértice (ápice)", 1, "ant", "Extremo inferior: origen del ligamento rotuliano."),
      L("cara-articular", "Cara articular", 2, "post", "Cara posterior que se desliza sobre la cara patelar del fémur.")
    ]
  },
  {
    id: "tibia",
    name: "Tibia",
    region: "inferior",
    file: "tibia",
    paired: true,
    level: 1,
    view: "ant",
    info: "Hueso medial y de carga de la pierna. Su borde anterior es subcutáneo (la «canilla»).",
    landmarks: [
      L("condilo-medial", "Cóndilo medial", 1, "ant", "Meseta que recibe el cóndilo medial del fémur."),
      L("condilo-lateral", "Cóndilo lateral", 1, "ant", "Bajo él se articula la cabeza del peroné."),
      L("eminencia-intercondilea", "Eminencia intercondílea", 2, "sup", "Inserta los ligamentos cruzados y los meniscos."),
      L("tuberosidad", "Tuberosidad de la tibia", 1, "ant", "Inserción del ligamento rotuliano (Osgood-Schlatter)."),
      L("borde-anterior", "Borde anterior", 2, "ant", "Cresta subcutánea de la diáfisis."),
      L("maleolo-medial", "Maléolo medial", 1, "ant", "Relieve interno del tobillo. Inserta el ligamento deltoideo."),
      L("escotadura-peronea", "Escotadura peronea", 3, "lat", "Recibe el extremo distal del peroné (sindesmosis)."),
      L("linea-soleo", "Línea del sóleo", 3, "post", "Origen del músculo sóleo.")
    ]
  },
  {
    id: "fibula",
    name: "Peroné (fíbula)",
    region: "inferior",
    file: "fibula",
    paired: true,
    level: 1,
    view: "lat",
    info: "Hueso lateral y delgado de la pierna. No soporta peso; estabiliza el tobillo.",
    landmarks: [
      L("cabeza", "Cabeza del peroné", 1, "lat", "Inserta el bíceps femoral y el colateral lateral."),
      L("cuello", "Cuello del peroné", 2, "lat", "Lo rodea el nervio peroneo común: se lesiona en fracturas o yesos ajustados (pie caído)."),
      L("maleolo-lateral", "Maléolo lateral", 1, "lat", "Relieve externo del tobillo; baja más que el medial."),
      L("diafisis", "Diáfisis", 1, "lat", "Cuerpo delgado: origen de los músculos peroneos.")
    ]
  },
  {
    id: "talus",
    name: "Astrágalo (talus)",
    region: "inferior",
    file: "talus",
    paired: true,
    level: 2,
    view: "sup",
    info: "Transmite el peso de la pierna al pie. No tiene inserciones musculares.",
    landmarks: [
      L("troclea", "Tróclea", 2, "sup", "Superficie superior que se articula con la tibia y los maléolos."),
      L("cabeza", "Cabeza del astrágalo", 2, "sup", "Anterior, se articula con el navicular."),
      L("cuello", "Cuello del astrágalo", 3, "sup", "Su fractura puede necrosar el cuerpo.")
    ]
  },
  {
    id: "calcaneus",
    name: "Calcáneo",
    region: "inferior",
    file: "calcaneus",
    paired: true,
    level: 2,
    view: "lat",
    info: "El hueso más grande del pie. Forma el talón.",
    landmarks: [
      L("tuberosidad", "Tuberosidad del calcáneo", 2, "lat", "Inserción del tendón de Aquiles."),
      L("sustentaculo", "Sustentáculo del astrágalo", 3, "med", "Repisa medial que sostiene el astrágalo; por debajo pasa el flexor largo del dedo gordo."),
      L("cara-cuboidea", "Carilla cuboidea", 3, "lat", "Se articula con el cuboides.")
    ]
  }
];

for (const b of BONES) for (const l of b.landmarks) l.pos = LANDMARK_POS[`${b.id}:${l.id}`];

export const BY_ID = new Map(BONES.map((b) => [b.id, b]));
export const getBone = (id: string) => BY_ID.get(id);
export const modelUrl = (file: string) => `/models/huesos/${file}.glb`;
export const regionLabel = (r: RegionId) => REGIONS.find((x) => x.id === r)?.label ?? r;
