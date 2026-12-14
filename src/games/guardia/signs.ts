import type { Region } from "./cases";

/**
 * Signos del examen físico ubicados en el cuerpo. Cada signo se dibuja en la escena 3D
 * cuando se examina su región, y al tocarlo la cámara se acerca a esa zona.
 */

export type SpotId =
  | "eyes"
  | "mouth"
  | "nose"
  | "face"
  | "neck"
  | "heart"
  | "lungs"
  | "lungL"
  | "lungR"
  | "abdomen"
  | "fossaR"
  | "uterus"
  | "perineum"
  | "flank"
  | "elbowR"
  | "wrist"
  | "hand"
  | "armR"
  | "ivSite"
  | "knees"
  | "legs"
  | "knee"
  | "urineBag";

export type Look =
  | "pupils-normal"
  | "pupils-pinpoint"
  | "pupils-dilated"
  | "sunken-eyes"
  | "jaundice"
  | "pale-mucosa"
  | "lips-swollen"
  | "dry-mucosa"
  | "facial-droop"
  | "face-edema"
  | "nasal-flaring"
  | "sweat"
  | "neck-jvd"
  | "neck-accessory"
  | "heart-regular"
  | "heart-irregular"
  | "lungs-wheeze"
  | "lungs-crackles"
  | "lungs-silentL"
  | "lungs-shallow"
  | "lungs-kussmaul"
  | "abd-palpate"
  | "abd-rebound"
  | "uterus-term"
  | "uterus-boggy"
  | "bleeding"
  | "lumbar"
  | "hives"
  | "mottled"
  | "edema"
  | "cap-refill"
  | "tremor"
  | "pulses"
  | "puncture"
  | "arm-weak"
  | "hyperreflexia"
  | "cyanosis"
  | "iv-redness"
  | "dark-urine";

export interface Sign {
  id: string;
  region: Region;
  spot: SpotId;
  look: Look;
  label: string;
}

/** Cómo se busca cada signo: técnica, sin revelar el diagnóstico */
export const HOW: Record<Look, string> = {
  "pupils-normal": "Ilumina cada ojo con la linterna: lo normal es 3–4 mm, iguales y que se contraigan con la luz.",
  "pupils-pinpoint": "Ilumina cada ojo: las pupilas de menos de 2 mm que casi no cambian se llaman puntiformes (miosis).",
  "pupils-dilated": "Ilumina cada ojo: pupilas grandes (más de 5 mm) que no se contraen son midriáticas.",
  "sunken-eyes": "Mira las órbitas y las mucosas: ojos hundidos y boca seca sugieren deshidratación importante.",
  jaundice: "Busca la ictericia en las escleras con buena luz: es donde primero se nota el color amarillo.",
  "pale-mucosa": "Baja el párpado inferior: una conjuntiva pálida en lugar de rosada sugiere anemia o sangrado.",
  "lips-swollen": "Observa labios, lengua y voz: el edema de la vía aérea superior puede cerrarla en minutos.",
  "dry-mucosa": "Mira la lengua y los labios: secos y agrietados indican falta de volumen.",
  "facial-droop": "Pide que sonría y muestre los dientes: busca asimetría de la comisura labial.",
  "face-edema": "Observa párpados y mejillas: la hinchazón de la cara es un signo de alarma en el embarazo.",
  "nasal-flaring": "Mira las alas de la nariz al respirar: se abren cuando el paciente lucha por respirar.",
  sweat: "Toca y mira la piel: palidez con sudor frío es señal de descarga adrenérgica o de shock.",
  "neck-jvd": "Mira el cuello a 45°: venas yugulares hinchadas y la tráquea fuera de la línea media.",
  "neck-accessory": "Mira el cuello: los esternocleidomastoideos tensos en cada inspiración indican trabajo respiratorio.",
  "heart-regular": "Ausculta los focos cardíacos: ritmo, frecuencia y presencia de soplos.",
  "heart-irregular": "Ausculta y toma el pulso a la vez: un ritmo irregularmente irregular sugiere fibrilación auricular.",
  "lungs-wheeze": "Ausculta ambos campos: las sibilancias son silbidos al espirar por bronquios estrechos.",
  "lungs-crackles": "Ausculta las bases: los crepitantes son como velcro al despegar, típicos de alvéolos con líquido.",
  "lungs-silentL": "Compara ambos lados: un hemitórax que no se expande y no se escucha es una emergencia.",
  "lungs-shallow": "Cuenta la frecuencia y mira la profundidad: respiración lenta y superficial = hipoventilación.",
  "lungs-kussmaul": "Observa el patrón: respiraciones profundas y rápidas compensan una acidosis metabólica.",
  "abd-palpate": "Palpa los cuatro cuadrantes, de lo que no duele a lo que duele. Busca defensa muscular.",
  "abd-rebound": "Presiona lento y suelta rápido: si duele más al soltar es rebote, signo de peritonitis.",
  "uterus-term": "Mide la altura uterina y palpa el epigastrio: el dolor en barra puede ser hepático.",
  "uterus-boggy": "Palpa el fondo uterino: tras el parto debe estar firme y bajo el ombligo.",
  bleeding: "Revisa apósitos y sábanas: cuantifica el sangrado, no lo estimes a ojo.",
  lumbar: "Golpea suave con el puño sobre la zona renal: el dolor sugiere compromiso del riñón.",
  hives: "Mira la piel completa: habones rojos elevados que cambian de lugar son urticaria.",
  mottled: "Mira las rodillas: el moteado violáceo es una señal temprana de mala perfusión.",
  edema: "Presiona 5 segundos sobre la tibia: si queda la marca (fóvea) hay edema.",
  "cap-refill": "Presiona la uña 5 segundos y suelta: debe recuperar el color en menos de 2 segundos.",
  tremor: "Observa las manos extendidas: temblor y sudor son signos de descarga adrenérgica.",
  pulses: "Palpa ambos pulsos radiales a la vez: compara intensidad, ritmo y simetría.",
  puncture: "Revisa pliegues y antebrazos: las marcas de punción orientan a consumo de drogas.",
  "arm-weak": "Pide que levante ambos brazos y los mantenga: el lado débil cae (prueba de Barré).",
  hyperreflexia: "Golpea el tendón rotuliano: una respuesta exagerada (hiperreflexia) avisa riesgo de convulsión.",
  cyanosis: "Mira dedos y labios: el tono azulado aparece cuando falta oxígeno en la sangre.",
  "iv-redness": "Revisa el sitio de la vía: enrojecimiento y dolor durante una transfusión son señal de alerta.",
  "dark-urine": "Mira la bolsa colectora: orina oscura (color té) puede ser hemoglobina en la orina."
};

const S = (region: Region, spot: SpotId, look: Look, label: string): Omit<Sign, "id"> => ({ region, spot, look, label });

const BY_CASE: Record<string, Omit<Sign, "id">[]> = {
  anafilaxia: [
    S("cabeza", "mouth", "lips-swollen", "Labios y lengua hinchados"),
    S("torax", "lungs", "lungs-wheeze", "Sibilancias difusas"),
    S("extremidades", "armR", "hives", "Habones en la piel")
  ],
  "iam-inferior": [
    S("cabeza", "face", "sweat", "Pálido y sudoroso"),
    S("torax", "heart", "heart-regular", "Ruidos cardíacos"),
    S("extremidades", "wrist", "pulses", "Pulsos simétricos")
  ],
  cetoacidosis: [
    S("cabeza", "eyes", "sunken-eyes", "Ojos hundidos, mucosas secas"),
    S("torax", "lungs", "lungs-kussmaul", "Respiración profunda y rápida"),
    S("abdomen", "abdomen", "abd-palpate", "Dolor abdominal difuso"),
    S("extremidades", "hand", "cap-refill", "Llenado capilar lento")
  ],
  hipoglucemia: [
    S("cabeza", "eyes", "pupils-normal", "Pupilas"),
    S("extremidades", "hand", "tremor", "Sudor y temblor fino")
  ],
  sepsis: [
    S("cabeza", "mouth", "dry-mucosa", "Mucosas secas"),
    S("torax", "lungR", "lungs-crackles", "Crepitantes en la base derecha"),
    S("extremidades", "knees", "mottled", "Piel moteada en rodillas")
  ],
  asma: [
    S("cabeza", "nose", "nasal-flaring", "Aleteo nasal"),
    S("torax", "lungs", "lungs-wheeze", "Sibilancias y tiraje"),
    S("extremidades", "neck", "neck-accessory", "Músculos accesorios")
  ],
  opioides: [
    S("cabeza", "eyes", "pupils-pinpoint", "Pupilas puntiformes"),
    S("torax", "lungs", "lungs-shallow", "Respiración lenta y superficial"),
    S("extremidades", "elbowR", "puncture", "Marcas de punción")
  ],
  preeclampsia: [
    S("cabeza", "face", "face-edema", "Edema facial"),
    S("abdomen", "uterus", "uterus-term", "Útero de 34 semanas"),
    S("extremidades", "legs", "edema", "Edema de piernas"),
    S("extremidades", "knee", "hyperreflexia", "Reflejo rotuliano")
  ],
  "hemorragia-posparto": [
    S("cabeza", "eyes", "pale-mucosa", "Mucosas pálidas"),
    S("abdomen", "uterus", "uterus-boggy", "Útero blando y alto"),
    S("abdomen", "perineum", "bleeding", "Sangrado vaginal"),
    S("extremidades", "hand", "cap-refill", "Llenado capilar lento")
  ],
  ectopico: [
    S("cabeza", "face", "sweat", "Palidez"),
    S("abdomen", "fossaR", "abd-rebound", "Rebote en fosa ilíaca derecha"),
    S("extremidades", "wrist", "pulses", "Pulso rápido y débil")
  ],
  acv: [
    S("cabeza", "mouth", "facial-droop", "Comisura desviada"),
    S("torax", "heart", "heart-irregular", "Ruidos arrítmicos"),
    S("extremidades", "armR", "arm-weak", "Brazo derecho débil")
  ],
  neumotorax: [
    S("cabeza", "neck", "neck-jvd", "Yugulares y tráquea"),
    S("torax", "lungL", "lungs-silentL", "Hemitórax izquierdo silente"),
    S("extremidades", "hand", "cyanosis", "Piel cianótica")
  ],
  "reaccion-transfusional": [
    S("cabeza", "eyes", "jaundice", "Escleras amarillas"),
    S("abdomen", "flank", "lumbar", "Dolor lumbar"),
    S("extremidades", "ivSite", "iv-redness", "Sitio de la vía enrojecido"),
    S("extremidades", "urineBag", "dark-urine", "Orina oscura")
  ]
};

export function signsOf(caseId: string): Sign[] {
  return (BY_CASE[caseId] ?? []).map((s, i) => ({ ...s, id: `${caseId}-${i}` }));
}
