import type { RegionId, View } from "./bones";

/**
 * Regiones armadas para el modo Explorar (columna completa, caja torácica...).
 * Cada malla del GLB es un hueso tocable; `bone` enlaza con la ficha del hueso
 * aislado cuando existe, para estudiar sus accidentes.
 */

export interface AssemblyPart {
  name: string;
  info: string;
  bone?: string;
}

export interface Assembly {
  id: string;
  name: string;
  region: RegionId;
  file: string;
  view: View;
  info: string;
  /** Acercamiento de la cámara (1 = normal; menos es más cerca) */
  distance?: number;
  parts: Record<string, AssemblyPart>;
}

const ORD = ["", "primera", "segunda", "tercera", "cuarta", "quinta", "sexta", "séptima", "octava", "novena", "décima", "undécima", "duodécima"];
const ORD_M = ["", "primer", "segundo", "tercer", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo", "undécimo", "duodécimo"];

function vertebrae(): Record<string, AssemblyPart> {
  const p: Record<string, AssemblyPart> = {
    atlas: { name: "Atlas (C1)", info: "Sin cuerpo vertebral: es un anillo que sostiene el cráneo y permite el «sí».", bone: "atlas" },
    axis: { name: "Axis (C2)", info: "Su diente (apófisis odontoides) es el eje sobre el que gira el atlas: el «no».", bone: "axis" }
  };
  for (let i = 3; i <= 7; i++)
    p[`c${i}`] = {
      name: `${cap(ORD[i])} vértebra cervical (C${i})`,
      info: i === 7 ? "Su espinosa larga se palpa en la base del cuello: referencia para contar vértebras." : "Cuerpo pequeño, apófisis transversas con agujero para la arteria vertebral y espinosa bífida.",
      bone: i === 7 ? "c7" : undefined
    };
  for (let i = 1; i <= 12; i++)
    p[`t${i}`] = {
      name: `${cap(ORD[i])} vértebra torácica (T${i})`,
      info: "Tiene carillas para las costillas en el cuerpo y en las apófisis transversas; espinosa larga e inclinada hacia abajo.",
      bone: i === 10 ? "t10" : undefined
    };
  for (let i = 1; i <= 5; i++)
    p[`l${i}`] = {
      name: `${cap(ORD[i])} vértebra lumbar (L${i})`,
      info: i === 4 ? "La línea que une las crestas ilíacas (Tuffier) cruza L4: guía para la punción lumbar entre L3-L4 o L4-L5." : "Cuerpo grande y reniforme que soporta el peso; espinosa corta y horizontal.",
      bone: i === 3 ? "l3" : undefined
    };
  return p;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const SACRUM: AssemblyPart = { name: "Sacro", info: "Cinco vértebras fusionadas que cierran la pelvis por detrás y transmiten el peso a los coxales.", bone: "sacrum" };

function ribs(): Record<string, AssemblyPart> {
  const p: Record<string, AssemblyPart> = {};
  for (const [s, side] of [["r", "derecha"], ["l", "izquierda"]] as const)
    for (let i = 1; i <= 12; i++)
      p[`rib${i}-${s}`] = {
        name: `${cap(ORD[i])} costilla ${side}`,
        info:
          i <= 7
            ? "Costilla verdadera: se une al esternón por su propio cartílago costal."
            : i <= 10
              ? "Costilla falsa: su cartílago se une al de la costilla de arriba (reborde costal)."
              : "Costilla flotante: termina libre en la pared abdominal, sin unirse al esternón.",
        bone: i === 6 && s === "r" ? "rib6" : undefined
      };
  return p;
}

const HAND: Record<string, AssemblyPart> = {
  scaphoid: { name: "Escafoides", info: "El hueso del carpo que más se fractura (caída sobre la mano). Duele en la tabaquera anatómica y puede necrosarse." },
  lunate: { name: "Semilunar", info: "El hueso del carpo que más se luxa; se relaciona con el túnel carpiano." },
  triquetral: { name: "Piramidal", info: "Fila proximal del carpo, del lado cubital." },
  pisiform: { name: "Pisiforme", info: "Hueso sesamoideo dentro del tendón del flexor cubital del carpo; se palpa en la muñeca." },
  trapezium: { name: "Trapecio", info: "Se articula con el primer metacarpiano en una articulación en silla de montar: permite la oposición del pulgar." },
  trapezoid: { name: "Trapezoide", info: "Fila distal del carpo, entre trapecio y grande." },
  capitate: { name: "Grande (capitado)", info: "El hueso más grande del carpo, en el centro de la muñeca." },
  hamate: { name: "Ganchoso", info: "Su gancho limita el canal de Guyon, por donde pasa el nervio cubital." }
};
const FINGERS = ["", "pulgar", "índice", "medio", "anular", "meñique"];
for (let i = 1; i <= 5; i++) {
  HAND[`mc${i}`] = { name: `${cap(ORD_M[i])} metacarpiano`, info: i === 5 ? "Su cuello se fractura al golpear con el puño (fractura del boxeador)." : "Forma la palma; su cabeza es el nudillo." };
  HAND[`pp${i}`] = { name: `Falange proximal del ${FINGERS[i]}`, info: "Primera falange del dedo, articulada con la cabeza del metacarpiano." };
  if (i > 1) HAND[`mp${i}`] = { name: `Falange media del ${FINGERS[i]}`, info: "El pulgar no tiene falange media: solo dos falanges." };
  HAND[`dp${i}`] = { name: `Falange distal del ${FINGERS[i]}`, info: "Sostiene la uña y el pulpejo del dedo." };
}

const FOOT: Record<string, AssemblyPart> = {
  talus: { name: "Astrágalo (talus)", info: "Transmite el peso de la tibia al pie; no tiene inserciones musculares.", bone: "talus" },
  calcaneus: { name: "Calcáneo", info: "El hueso del talón; en él se inserta el tendón de Aquiles.", bone: "calcaneus" },
  navicular: { name: "Navicular (escafoides del pie)", info: "Clave del arco longitudinal medial; su tuberosidad recibe al tibial posterior." },
  cuboid: { name: "Cuboides", info: "Borde lateral del pie; tiene un surco para el tendón del peroneo largo." },
  "cun-med": { name: "Cuneiforme medial", info: "El mayor de los tres cuneiformes; se articula con el primer metatarsiano." },
  "cun-int": { name: "Cuneiforme intermedio", info: "El más pequeño de los cuneiformes." },
  "cun-lat": { name: "Cuneiforme lateral", info: "Entre el cuneiforme intermedio y el cuboides." }
};
const TOES = ["", "dedo gordo", "segundo dedo", "tercer dedo", "cuarto dedo", "quinto dedo"];
for (let i = 1; i <= 5; i++) {
  FOOT[`mt${i}`] = { name: `${cap(ORD_M[i])} metatarsiano`, info: i === 5 ? "Su base se fractura en las torceduras del tobillo (fractura de Jones / avulsión)." : "Forma el antepié; su cabeza apoya en el suelo al caminar." };
  FOOT[`tpp${i}`] = { name: `Falange proximal del ${TOES[i]}`, info: "Primera falange del dedo del pie." };
  if (i > 1) FOOT[`tmp${i}`] = { name: `Falange media del ${TOES[i]}`, info: "El dedo gordo no tiene falange media." };
  FOOT[`tdp${i}`] = { name: `Falange distal del ${TOES[i]}`, info: "Sostiene la uña del dedo." };
}

const vert = vertebrae();
const pick = (src: Record<string, AssemblyPart>, keys: string[]) => Object.fromEntries(keys.map((k) => [k, src[k]]));

export const ASSEMBLIES: Assembly[] = [
  {
    id: "columna-completa",
    name: "Columna completa",
    region: "columna",
    file: "columna-completa",
    view: "lat",
    distance: 0.85,
    info: "7 cervicales, 12 torácicas, 5 lumbares y el sacro. De perfil se ven las curvas: lordosis cervical y lumbar, cifosis torácica y sacra.",
    parts: { ...vert, sacrum: SACRUM }
  },
  {
    id: "torax-completo",
    name: "Caja torácica",
    region: "torax",
    file: "torax-completo",
    view: "ant",
    info: "12 pares de costillas, sus cartílagos, el esternón y las 12 vértebras torácicas. Protege corazón y pulmones y se mueve con la respiración.",
    parts: {
      ...pick(vert, Array.from({ length: 12 }, (_, i) => `t${i + 1}`)),
      ...ribs(),
      "cart-r": { name: "Cartílagos costales derechos", info: "Unen las costillas al esternón y dan elasticidad al tórax. Del 8.º al 10.º forman el reborde costal." },
      "cart-l": { name: "Cartílagos costales izquierdos", info: "Unen las costillas al esternón y dan elasticidad al tórax. Del 8.º al 10.º forman el reborde costal." },
      manubrium: { name: "Manubrio del esternón", info: "Parte superior del esternón; se articula con las clavículas y la primera costilla.", bone: "esternon" },
      "sternum-body": { name: "Cuerpo del esternón", info: "Recibe los cartílagos de la 2.ª a la 7.ª costilla. Aquí se comprime en la RCP (mitad inferior).", bone: "esternon" },
      xiphoid: { name: "Apófisis xifoides", info: "Punta del esternón; referencia para no comprimir demasiado abajo en la RCP.", bone: "esternon" }
    }
  },
  {
    id: "pelvis-completa",
    name: "Pelvis completa",
    region: "pelvis",
    file: "pelvis-completa",
    view: "ant",
    distance: 1.35,
    info: "Los dos coxales y el sacro forman el anillo pélvico, que sostiene las vísceras y transmite el peso a las piernas.",
    parts: {
      l4: vert.l4,
      l5: vert.l5,
      sacrum: SACRUM,
      "hip-r": { name: "Coxal derecho", info: "Ilion, isquion y pubis fusionados en el acetábulo.", bone: "hip" },
      "hip-l": { name: "Coxal izquierdo", info: "Ilion, isquion y pubis fusionados en el acetábulo.", bone: "hip" }
    }
  },
  {
    id: "superior-completo",
    name: "Miembro superior completo",
    region: "superior",
    file: "superior-completo",
    view: "ant",
    distance: 0.85,
    info: "Cintura escapular (clavícula y escápula), brazo, antebrazo y los 27 huesos de la mano. Lado derecho en posición anatómica.",
    parts: {
      clavicle: { name: "Clavícula", info: "Une el miembro superior al tronco; se fractura con frecuencia en su tercio medio.", bone: "clavicle" },
      scapula: { name: "Escápula", info: "Hueso plano que se desliza sobre la pared posterior del tórax.", bone: "scapula" },
      humerus: { name: "Húmero", info: "Hueso del brazo; el nervio radial rodea su diáfisis.", bone: "humerus" },
      radius: { name: "Radio", info: "Hueso lateral del antebrazo; gira alrededor del cúbito en la pronación.", bone: "radius" },
      ulna: { name: "Cúbito (ulna)", info: "Hueso medial del antebrazo; su olécranon es el codo.", bone: "ulna" },
      ...HAND
    }
  },
  {
    id: "inferior-completo",
    name: "Miembro inferior completo",
    region: "inferior",
    file: "inferior-completo",
    view: "ant",
    distance: 0.85,
    info: "Muslo, rodilla, pierna y los 26 huesos del pie. Lado derecho en posición anatómica.",
    parts: {
      femur: { name: "Fémur", info: "El hueso más largo del cuerpo.", bone: "femur" },
      patella: { name: "Rótula (patela)", info: "Sesamoideo en el tendón del cuádriceps.", bone: "patella" },
      tibia: { name: "Tibia", info: "Soporta el peso de la pierna; su cara medial es subcutánea.", bone: "tibia" },
      fibula: { name: "Peroné (fíbula)", info: "Hueso lateral de la pierna; forma el maléolo lateral.", bone: "fibula" },
      ...FOOT
    }
  }
];

export const getAssembly = (id: string) => ASSEMBLIES.find((a) => a.id === id);
