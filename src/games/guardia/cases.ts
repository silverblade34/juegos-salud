import type { CareerId } from "@/core/content/schema";

/**
 * Contenido de Guardia. Los exámenes y tratamientos son un catálogo común: cada caso
 * solo define los resultados que salen alterados y el efecto de lo que importa.
 * Lo que un caso no menciona da un resultado normal (examen) o no cambia nada (tratamiento),
 * así el jugador tiene que razonar qué pedir en vez de pulsar todo.
 *
 * Material educativo simplificado: no reemplaza guías clínicas ni la supervisión docente.
 */

export interface Vitals {
  hr: number;
  sbp: number;
  dbp: number;
  rr: number;
  spo2: number;
  temp: number;
}

export interface ExamDef {
  id: string;
  label: string;
  minutes: number;
  normal: string;
}

export interface TreatmentDef {
  id: string;
  label: string;
  minutes: number;
}

export const EXAMS: ExamDef[] = [
  { id: "glucosa", label: "Glucosa capilar", minutes: 1, normal: "98 mg/dL." },
  { id: "ecg", label: "Electrocardiograma", minutes: 4, normal: "Ritmo sinusal, sin alteraciones agudas." },
  { id: "gases", label: "Gasometría arterial", minutes: 8, normal: "pH 7,40 · pCO₂ 40 · HCO₃ 24 · pO₂ 92." },
  { id: "hemograma", label: "Hemograma", minutes: 12, normal: "Hemoglobina, leucocitos y plaquetas normales." },
  { id: "electrolitos", label: "Electrolitos", minutes: 12, normal: "Na 140 · K 4,2 · Cl 102." },
  { id: "lactato", label: "Lactato", minutes: 8, normal: "1,1 mmol/L." },
  { id: "troponina", label: "Troponina", minutes: 15, normal: "Negativa." },
  { id: "coagulacion", label: "Perfil de coagulación", minutes: 12, normal: "TP, INR y fibrinógeno normales." },
  { id: "funcion_hepatica", label: "Perfil hepático", minutes: 12, normal: "Transaminasas y bilirrubinas normales." },
  { id: "orina", label: "Examen de orina", minutes: 10, normal: "Sin alteraciones." },
  { id: "bhcg", label: "β-hCG", minutes: 10, normal: "Negativa." },
  { id: "hemocultivos", label: "Hemocultivos", minutes: 3, normal: "Tomados. El resultado demora 48 horas." },
  { id: "rx_torax", label: "Radiografía de tórax", minutes: 12, normal: "Sin alteraciones." },
  { id: "eco_fast", label: "Ecografía FAST", minutes: 6, normal: "Sin líquido libre ni derrame pericárdico." },
  { id: "eco_obstetrica", label: "Ecografía obstétrica / transvaginal", minutes: 8, normal: "Sin hallazgos patológicos." },
  { id: "tac_cerebral", label: "TAC cerebral sin contraste", minutes: 15, normal: "Sin hallazgos agudos." }
];

export const TREATMENTS: TreatmentDef[] = [
  { id: "oxigeno", label: "Oxígeno / ventilación asistida", minutes: 1 },
  { id: "fluidos", label: "Cristaloides EV en bolo", minutes: 3 },
  { id: "adrenalina_im", label: "Adrenalina IM", minutes: 1 },
  { id: "antihistaminico", label: "Antihistamínico EV", minutes: 2 },
  { id: "corticoide", label: "Corticoide sistémico", minutes: 2 },
  { id: "salbutamol", label: "Salbutamol nebulizado", minutes: 3 },
  { id: "ipratropio", label: "Bromuro de ipratropio", minutes: 2 },
  { id: "magnesio", label: "Sulfato de magnesio EV", minutes: 3 },
  { id: "aspirina", label: "Aspirina masticada", minutes: 1 },
  { id: "nitro", label: "Nitroglicerina sublingual", minutes: 1 },
  { id: "heparina", label: "Heparina", minutes: 2 },
  { id: "reperfusion", label: "Cateterismo / angioplastia urgente", minutes: 5 },
  { id: "trombolisis", label: "Trombólisis EV (alteplasa)", minutes: 4 },
  { id: "insulina", label: "Insulina EV en infusión", minutes: 2 },
  { id: "dextrosa", label: "Dextrosa hipertónica EV", minutes: 1 },
  { id: "potasio", label: "Cloruro de potasio EV", minutes: 2 },
  { id: "bicarbonato", label: "Bicarbonato de sodio EV", minutes: 2 },
  { id: "antibiotico", label: "Antibióticos de amplio espectro", minutes: 2 },
  { id: "vasopresor", label: "Noradrenalina", minutes: 3 },
  { id: "naloxona", label: "Naloxona", minutes: 1 },
  { id: "diazepam", label: "Diazepam EV", minutes: 1 },
  { id: "antihipertensivo", label: "Antihipertensivo EV (labetalol)", minutes: 2 },
  { id: "betabloqueador", label: "Betabloqueador EV", minutes: 2 },
  { id: "furosemida", label: "Furosemida EV", minutes: 2 },
  { id: "paracetamol", label: "Paracetamol", minutes: 1 },
  { id: "oxitocina", label: "Oxitocina", minutes: 2 },
  { id: "masaje", label: "Masaje uterino bimanual", minutes: 2 },
  { id: "tranexamico", label: "Ácido tranexámico", minutes: 2 },
  { id: "descompresion", label: "Descompresión torácica con aguja", minutes: 2 },
  { id: "detener_transfusion", label: "Detener la transfusión", minutes: 1 },
  { id: "cirugia", label: "Llamar a cirugía / sala de operaciones", minutes: 4 }
];

/** Regiones que se exploran tocando al paciente en la escena 3D */
export type Region = "cabeza" | "torax" | "abdomen" | "extremidades";

export const REGIONS: { id: Region; label: string; what: string; normal: string }[] = [
  { id: "cabeza", label: "Cabeza y cuello", what: "Conciencia, pupilas, mucosas, cuello", normal: "Despierto y orientado. Pupilas isocóricas reactivas. Mucosas húmedas. Cuello sin ingurgitación yugular." },
  { id: "torax", label: "Tórax", what: "Ruidos respiratorios y cardíacos", normal: "Murmullo vesicular conservado, sin ruidos agregados. Ruidos cardíacos rítmicos, sin soplos." },
  { id: "abdomen", label: "Abdomen", what: "Palpación, dolor, útero", normal: "Blando, depresible, no doloroso. Ruidos hidroaéreos presentes." },
  { id: "extremidades", label: "Extremidades y piel", what: "Perfusión, pulsos, edema, piel", normal: "Llenado capilar menor de 2 segundos, pulsos presentes, sin edema. Piel tibia." }
];

/** Minutos que toma explorar una región */
export const EXPLORE_MINUTES = 1;

export const getExam = (id: string) => EXAMS.find((e) => e.id === id)!;
export const getTreatment = (id: string) => TREATMENTS.find((t) => t.id === id)!;

export type Effect = "key" | "helpful" | "harmful" | "neutral";

export interface CaseTreatment {
  effect: Effect;
  feedback: string;
  /** Los tratamientos clave con el mismo `key` son alternativas válidas (basta uno) */
  key?: string;
  /** Examen que debe estar hecho antes; si no, el tratamiento cuenta como dañino */
  requires?: string;
  requiresFeedback?: string;
}

export interface GuardiaCase {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  careers: CareerId[];
  patient: { name: string; age: number; sex: "F" | "M"; complaint: string; story: string };
  /** Signos con estabilidad 0 (crítico) y 100 (estable) */
  vitals: { bad: Vitals; good: Vitals };
  /** Estabilidad con la que llega (0–100) */
  start: number;
  /** Puntos de estabilidad que pierde por minuto mientras falten tratamientos clave */
  decay: number;
  results: Record<string, string>;
  /** Hallazgos del examen físico por región (lo no definido es normal) */
  physical: Partial<Record<Region, string>>;
  treatments: Record<string, CaseTreatment>;
  diagnosis: { correct: string; wrong: string[]; explanation: string };
  teaching: string;
  /** Detalles visuales de la escena 3D */
  scene?: { pregnant?: boolean; transfusion?: boolean };
}

const ALL: CareerId[] = ["medicina", "enfermeria", "obstetricia"];
const MED_ENF: CareerId[] = ["medicina", "enfermeria"];

export const CASES: GuardiaCase[] = [
  {
    id: "anafilaxia",
    title: "Picadura de abeja",
    level: 1,
    careers: ALL,
    patient: { name: "Rosa", age: 24, sex: "F", complaint: "Dificultad para respirar y ronchas tras una picadura de abeja", story: "Hace 10 minutos. Urticaria generalizada, labios hinchados, voz ronca y sibilancias. Sin antecedentes." },
    vitals: { bad: { hr: 142, sbp: 62, dbp: 36, rr: 32, spo2: 82, temp: 36.8 }, good: { hr: 88, sbp: 118, dbp: 74, rr: 16, spo2: 98, temp: 36.8 } },
    start: 45,
    decay: 1.6,
    results: {},
    physical: {
      cabeza: "Edema de labios y lengua, voz ronca. Ansiosa.",
      torax: "Sibilancias difusas en ambos campos pulmonares.",
      extremidades: "Ronchas (habones) generalizadas. Piel fría, pulso débil y rápido."
    },
    treatments: {
      adrenalina_im: { effect: "key", feedback: "La adrenalina IM en el muslo es el tratamiento de primera línea; se repite a los 5–15 min si no mejora." },
      fluidos: { effect: "key", feedback: "Con hipotensión, los cristaloides en bolo recuperan la presión." },
      oxigeno: { effect: "helpful", feedback: "Oxígeno a alto flujo mientras actúa la adrenalina." },
      antihistaminico: { effect: "helpful", feedback: "Alivia la urticaria, pero nunca reemplaza a la adrenalina." },
      corticoide: { effect: "helpful", feedback: "Puede evitar síntomas tardíos; su efecto tarda horas." },
      salbutamol: { effect: "helpful", feedback: "Ayuda con el broncoespasmo que persiste." },
      betabloqueador: { effect: "harmful", feedback: "Los betabloqueadores empeoran la anafilaxia y bloquean el efecto de la adrenalina." }
    },
    diagnosis: { correct: "Anafilaxia", wrong: ["Crisis asmática", "Angioedema hereditario", "Crisis de ansiedad"], explanation: "Compromiso de piel y mucosas con dificultad respiratoria e hipotensión tras un alérgeno." },
    teaching: "Anafilaxia: adrenalina IM 0,5 mg (1 mg/mL) en la cara anterolateral del muslo, cuanto antes. Fluidos si hay hipotensión. Antihistamínicos y corticoides son complementos."
  },
  {
    id: "iam-inferior",
    title: "Dolor en el pecho",
    level: 2,
    careers: MED_ENF,
    patient: { name: "Jorge", age: 62, sex: "M", complaint: "Dolor opresivo en el pecho desde hace 1 hora", story: "Irradia al brazo izquierdo y la mandíbula, está sudoroso. Hipertenso y fumador." },
    vitals: { bad: { hr: 122, sbp: 80, dbp: 50, rr: 26, spo2: 89, temp: 36.6 }, good: { hr: 78, sbp: 128, dbp: 80, rr: 16, spo2: 96, temp: 36.6 } },
    start: 55,
    decay: 1.0,
    results: {
      ecg: "Elevación del ST en DII, DIII y aVF, con descenso especular en DI y aVL.",
      troponina: "Elevada y en aumento."
    },
    physical: {
      cabeza: "Pálido y sudoroso, angustiado.",
      torax: "Ruidos cardíacos rítmicos, sin soplos. Murmullo vesicular conservado.",
      extremidades: "Piel fría y húmeda. Pulsos presentes y simétricos (ayuda a descartar disección)."
    },
    treatments: {
      aspirina: { effect: "key", feedback: "La antiagregación con aspirina reduce la mortalidad del síndrome coronario agudo." },
      reperfusion: { effect: "key", key: "reperfusion", requires: "ecg", requiresFeedback: "¿Reperfusión sin ECG? Primero confirma la elevación del ST.", feedback: "Con ST elevado, la angioplastia urgente salva miocardio: tiempo es músculo." },
      trombolisis: { effect: "key", key: "reperfusion", requires: "ecg", requiresFeedback: "No se tromboliza sin confirmar el infarto con un ECG.", feedback: "Si no hay hemodinamia a tiempo, la trombólisis es una reperfusión válida." },
      heparina: { effect: "helpful", feedback: "La anticoagulación acompaña a la reperfusión." },
      nitro: { effect: "harmful", feedback: "En un infarto inferior puede haber compromiso del ventrículo derecho: la nitroglicerina puede causar hipotensión grave." },
      oxigeno: { effect: "neutral", feedback: "Solo está indicado si la SpO₂ es menor de 90 %." }
    },
    diagnosis: { correct: "Infarto agudo de miocardio con elevación del ST (inferior)", wrong: ["Disección aórtica", "Pericarditis aguda", "Tromboembolismo pulmonar"], explanation: "Dolor típico con ST elevado en DII, DIII y aVF y troponina en aumento." },
    teaching: "IAM con ST elevado: ECG en menos de 10 minutos, aspirina y reperfusión urgente. En el infarto inferior evita nitratos si hay hipotensión o compromiso del ventrículo derecho."
  },
  {
    id: "cetoacidosis",
    title: "Vómitos y respiración rápida",
    level: 2,
    careers: MED_ENF,
    patient: { name: "Lucía", age: 19, sex: "F", complaint: "Vómitos, dolor abdominal y respiración rápida", story: "Diabética tipo 1, dejó la insulina hace 2 días. Aliento a frutas, mucosas secas, respiración profunda." },
    vitals: { bad: { hr: 136, sbp: 82, dbp: 48, rr: 34, spo2: 97, temp: 37.2 }, good: { hr: 92, sbp: 112, dbp: 70, rr: 18, spo2: 98, temp: 37 } },
    start: 50,
    decay: 0.8,
    results: {
      glucosa: "512 mg/dL.",
      gases: "pH 7,08 · pCO₂ 18 · HCO₃ 6 · anión gap 28.",
      electrolitos: "Na 132 · K 4,1 · Cl 98.",
      orina: "Glucosa ++++ y cuerpos cetónicos +++."
    },
    physical: {
      cabeza: "Mucosas muy secas, ojos hundidos, aliento a frutas (cetonas). Somnolienta.",
      torax: "Respiración profunda y rápida (Kussmaul), sin ruidos agregados.",
      abdomen: "Doloroso en forma difusa, sin defensa ni signos de abdomen agudo.",
      extremidades: "Llenado capilar de 4 segundos: deshidratación."
    },
    treatments: {
      fluidos: { effect: "key", feedback: "La hidratación es lo primero: corrige la hipovolemia y ya baja la glucosa." },
      insulina: { effect: "key", requires: "electrolitos", requiresFeedback: "Antes de la insulina hay que conocer el potasio: si está bajo (< 3,3), la insulina puede causar arritmias graves.", feedback: "Con el potasio conocido, la insulina en infusión frena la cetogénesis." },
      potasio: { effect: "helpful", feedback: "Con K normal se agrega potasio a los sueros porque la insulina lo hará bajar." },
      bicarbonato: { effect: "harmful", feedback: "No se usa de rutina: solo con pH menor de 6,9." },
      dextrosa: { effect: "harmful", feedback: "Todavía no: la dextrosa se agrega cuando la glucosa baja a unos 200–250 mg/dL." }
    },
    diagnosis: { correct: "Cetoacidosis diabética", wrong: ["Estado hiperosmolar hiperglucémico", "Gastroenteritis aguda", "Pancreatitis aguda"], explanation: "Hiperglucemia, acidosis metabólica con anión gap elevado y cetonas positivas." },
    teaching: "Cetoacidosis: fluidos primero, conocer el potasio antes de la insulina, insulina en infusión y reponer potasio. Agregar dextrosa cuando la glucosa baje."
  },
  {
    id: "hipoglucemia",
    title: "Confuso y sudoroso",
    level: 1,
    careers: ALL,
    patient: { name: "Alberto", age: 70, sex: "M", complaint: "Encontrado confuso y sudoroso en casa", story: "Diabético tipo 2 con insulina. No cenó anoche. Habla incoherente y tiembla." },
    vitals: { bad: { hr: 118, sbp: 150, dbp: 90, rr: 20, spo2: 97, temp: 36.2 }, good: { hr: 82, sbp: 132, dbp: 80, rr: 16, spo2: 98, temp: 36.5 } },
    start: 40,
    decay: 1.3,
    results: { glucosa: "38 mg/dL." },
    physical: {
      cabeza: "Confuso, no obedece órdenes. Pupilas normales. Sin desviación de la comisura.",
      extremidades: "Sudoración profusa, temblor fino. Mueve las cuatro extremidades."
    },
    treatments: {
      dextrosa: { effect: "key", requires: "glucosa", requiresFeedback: "Confirma primero con una glucosa capilar: toma un minuto y evita errores.", feedback: "La dextrosa hipertónica corrige la hipoglucemia en minutos." },
      insulina: { effect: "harmful", feedback: "¡La insulina empeora la hipoglucemia!" },
      diazepam: { effect: "harmful", feedback: "Sedar a un paciente confuso oculta la causa y deprime la respiración." },
      naloxona: { effect: "neutral", feedback: "No hay datos de intoxicación por opioides." }
    },
    diagnosis: { correct: "Hipoglucemia severa", wrong: ["ACV isquémico", "Intoxicación alcohólica", "Demencia"], explanation: "Síntomas neuroglucopénicos y adrenérgicos con glucosa de 38 mg/dL." },
    teaching: "Ante todo paciente con alteración de conciencia: glucosa capilar. Si está baja, dextrosa EV (o glucagón IM sin vía). Luego buscar la causa y vigilar, sobre todo con sulfonilureas o insulina de acción larga."
  },
  {
    id: "sepsis",
    title: "Fiebre y confusión",
    level: 2,
    careers: MED_ENF,
    patient: { name: "Carmen", age: 68, sex: "F", complaint: "Fiebre, tos y confusión desde ayer", story: "Tos con flema amarillenta hace 4 días. Ahora somnolienta, con piel fría y moteada." },
    vitals: { bad: { hr: 132, sbp: 70, dbp: 40, rr: 30, spo2: 86, temp: 39.6 }, good: { hr: 90, sbp: 115, dbp: 70, rr: 18, spo2: 95, temp: 37.8 } },
    start: 45,
    decay: 1.0,
    results: {
      lactato: "4,6 mmol/L (elevado).",
      hemograma: "Leucocitos 21 000 con desviación a la izquierda.",
      rx_torax: "Consolidación en el lóbulo inferior derecho.",
      hemocultivos: "Tomados antes del antibiótico: bien hecho. Resultado en 48 horas.",
      gases: "pH 7,30 · pCO₂ 32 · HCO₃ 16."
    },
    physical: {
      cabeza: "Somnolienta, desorientada. Mucosas secas.",
      torax: "Crepitantes y soplo tubárico en la base derecha.",
      extremidades: "Piel moteada en rodillas, llenado capilar de 5 segundos: hipoperfusión."
    },
    treatments: {
      antibiotico: { effect: "key", feedback: "En el shock séptico, cada hora de retraso del antibiótico aumenta la mortalidad." },
      fluidos: { effect: "key", feedback: "30 mL/kg de cristaloides en las primeras 3 horas si hay hipotensión o lactato ≥ 4." },
      vasopresor: { effect: "helpful", feedback: "Noradrenalina si sigue hipotensa tras los fluidos (meta PAM ≥ 65 mmHg)." },
      oxigeno: { effect: "helpful", feedback: "Corrige la hipoxemia de la neumonía." },
      paracetamol: { effect: "helpful", feedback: "Baja la fiebre y el consumo de oxígeno." },
      furosemida: { effect: "harmful", feedback: "Un diurético en un paciente en shock empeora la hipoperfusión." }
    },
    diagnosis: { correct: "Shock séptico de origen pulmonar", wrong: ["Insuficiencia cardíaca descompensada", "Tromboembolismo pulmonar", "Shock hipovolémico"], explanation: "Infección pulmonar con hipotensión, lactato elevado y disfunción de órganos." },
    teaching: "Sepsis: hemocultivos sin retrasar el antibiótico, antibiótico en la primera hora, fluidos y vasopresor si persiste la hipotensión. El lactato ayuda a medir la gravedad."
  },
  {
    id: "asma",
    title: "Silbido en el pecho",
    level: 1,
    careers: ALL,
    patient: { name: "Diego", age: 16, sex: "M", complaint: "No puede respirar y le silba el pecho", story: "Asmático, se le acabó el inhalador hace una semana. Solo habla con palabras sueltas." },
    vitals: { bad: { hr: 145, sbp: 110, dbp: 70, rr: 38, spo2: 84, temp: 36.9 }, good: { hr: 96, sbp: 118, dbp: 74, rr: 18, spo2: 97, temp: 36.9 } },
    start: 50,
    decay: 1.1,
    results: {
      gases: "pH 7,44 · pCO₂ 34 · pO₂ 58. (Si el pCO₂ subiera a lo normal sería signo de agotamiento.)",
      rx_torax: "Hiperinsuflación, sin neumotórax."
    },
    physical: {
      cabeza: "Habla con palabras sueltas, aleteo nasal. Prefiere estar sentado.",
      torax: "Sibilancias espiratorias difusas, tiraje intercostal y espiración prolongada.",
      extremidades: "Sin edema. Uso de músculos accesorios del cuello."
    },
    treatments: {
      salbutamol: { effect: "key", feedback: "El broncodilatador de acción corta es la base del tratamiento." },
      oxigeno: { effect: "key", feedback: "Meta de SpO₂ entre 93 y 95 %." },
      corticoide: { effect: "key", feedback: "Reduce la inflamación y las recaídas; dalo temprano porque tarda horas." },
      ipratropio: { effect: "helpful", feedback: "Sumado al salbutamol mejora la broncodilatación en crisis graves." },
      magnesio: { effect: "helpful", feedback: "En crisis graves que no responden al tratamiento inicial." },
      diazepam: { effect: "harmful", feedback: "Los sedantes deprimen la respiración en plena crisis asmática." },
      betabloqueador: { effect: "harmful", feedback: "Los betabloqueadores provocan broncoespasmo." }
    },
    diagnosis: { correct: "Crisis asmática severa", wrong: ["Anafilaxia", "Neumotórax espontáneo", "Neumonía"], explanation: "Asmático conocido con sibilancias, taquipnea, hipoxemia y habla entrecortada." },
    teaching: "Crisis asmática: salbutamol (con ipratropio si es grave), oxígeno a meta, corticoide sistémico temprano y magnesio si no responde. Nunca sedar."
  },
  {
    id: "opioides",
    title: "Inconsciente en el baño",
    level: 1,
    careers: ALL,
    patient: { name: "Paciente sin identificar", age: 30, sex: "M", complaint: "Encontrado inconsciente en un baño público", story: "Respira muy lento, pupilas puntiformes y una jeringa a su lado." },
    vitals: { bad: { hr: 52, sbp: 88, dbp: 52, rr: 4, spo2: 72, temp: 36 }, good: { hr: 84, sbp: 120, dbp: 76, rr: 14, spo2: 97, temp: 36.5 } },
    start: 35,
    decay: 1.5,
    results: {
      glucosa: "92 mg/dL (se descarta hipoglucemia).",
      gases: "pH 7,22 · pCO₂ 68 · HCO₃ 26 (acidosis respiratoria)."
    },
    physical: {
      cabeza: "No responde a la voz, solo al dolor. Pupilas puntiformes (miosis).",
      torax: "Respiración muy lenta y superficial.",
      extremidades: "Marcas de punción en el pliegue del codo."
    },
    treatments: {
      naloxona: { effect: "key", feedback: "Revierte la depresión respiratoria. Su efecto dura menos que algunos opioides: vigila y repite si hace falta." },
      oxigeno: { effect: "key", feedback: "Ventila con bolsa-mascarilla y oxígeno mientras actúa la naloxona." },
      diazepam: { effect: "harmful", feedback: "Otro depresor del sistema nervioso agrava la hipoventilación." },
      dextrosa: { effect: "neutral", feedback: "Sin hipoglucemia no aporta nada." }
    },
    diagnosis: { correct: "Intoxicación por opioides", wrong: ["Intoxicación por benzodiacepinas", "Hipoglucemia", "ACV de tronco"], explanation: "Tríada: coma, miosis puntiforme y depresión respiratoria." },
    teaching: "Intoxicación por opioides: vía aérea y ventilación primero, naloxona titulada y observación porque puede volver a dormirse cuando pase el efecto."
  },
  {
    id: "preeclampsia",
    title: "Gestante con cefalea",
    level: 2,
    careers: ALL,
    patient: { name: "Mariela", age: 28, sex: "F", complaint: "Dolor de cabeza intenso y ve lucecitas", story: "Gestante de 34 semanas, primer embarazo. Dolor en la boca del estómago y edema de manos y cara." },
    vitals: { bad: { hr: 110, sbp: 182, dbp: 118, rr: 22, spo2: 95, temp: 36.8 }, good: { hr: 86, sbp: 142, dbp: 92, rr: 16, spo2: 98, temp: 36.8 } },
    start: 50,
    decay: 1.0,
    results: {
      orina: "Proteinuria +++.",
      hemograma: "Plaquetas 95 000.",
      funcion_hepatica: "TGO 210 · TGP 180 (elevadas).",
      eco_obstetrica: "Feto vivo de 34 semanas, sin signos de desprendimiento."
    },
    physical: {
      cabeza: "Cefalea intensa, ve destellos de luz. Edema facial.",
      abdomen: "Útero acorde a 34 semanas, sin contracciones. Dolor a la palpación en epigastrio e hipocondrio derecho.",
      extremidades: "Edema de manos y piernas. Reflejos osteotendinosos aumentados (hiperreflexia)."
    },
    treatments: {
      magnesio: { effect: "key", feedback: "El sulfato de magnesio previene la eclampsia. Vigila reflejos, diuresis y frecuencia respiratoria." },
      antihipertensivo: { effect: "key", feedback: "Bajar la PA por debajo de 160/110 protege del ACV materno, sin bajarla bruscamente." },
      cirugia: { effect: "helpful", feedback: "Terminar la gestación es el tratamiento definitivo una vez estabilizada la madre." },
      diazepam: { effect: "neutral", feedback: "No es la primera elección para prevenir la eclampsia." },
      furosemida: { effect: "harmful", feedback: "En la preeclampsia el volumen intravascular ya está bajo: el diurético no está indicado." }
    },
    diagnosis: { correct: "Preeclampsia con signos de severidad", wrong: ["Hipertensión crónica", "Migraña con aura", "Desprendimiento prematuro de placenta"], explanation: "Hipertensión desde la semana 20 con proteinuria, síntomas neurológicos, plaquetopenia y transaminasas elevadas." },
    scene: { pregnant: true },
    teaching: "Preeclampsia severa: sulfato de magnesio, antihipertensivo si PA ≥ 160/110, monitoreo materno-fetal y planificar el parto. Plaquetas bajas y transaminasas altas sugieren síndrome HELLP."
  },
  {
    id: "hemorragia-posparto",
    title: "Sangrado tras el parto",
    level: 2,
    careers: ALL,
    patient: { name: "Sandra", age: 32, sex: "F", complaint: "Sangrado abundante 20 minutos después del parto", story: "Parto vaginal de un bebé de 4,2 kg tras un trabajo de parto prolongado. Útero blando, por encima del ombligo." },
    vitals: { bad: { hr: 140, sbp: 70, dbp: 40, rr: 28, spo2: 93, temp: 36.4 }, good: { hr: 92, sbp: 110, dbp: 68, rr: 18, spo2: 98, temp: 36.6 } },
    start: 45,
    decay: 1.4,
    results: {
      hemograma: "Hemoglobina 7,2 g/dL.",
      coagulacion: "TP y fibrinógeno normales.",
      eco_obstetrica: "Cavidad uterina sin restos placentarios evidentes."
    },
    physical: {
      cabeza: "Pálida, ansiosa, mucosas descoloridas.",
      abdomen: "Útero blando, aumentado de tamaño, por encima del ombligo (no está contraído). Sangrado vaginal abundante.",
      extremidades: "Piel fría, llenado capilar de 4 segundos."
    },
    treatments: {
      masaje: { effect: "key", feedback: "El masaje uterino es la primera maniobra ante un útero atónico." },
      oxitocina: { effect: "key", feedback: "La oxitocina es el uterotónico de primera línea." },
      fluidos: { effect: "key", feedback: "Dos vías gruesas y cristaloides; valorar transfusión." },
      tranexamico: { effect: "helpful", feedback: "Dentro de las 3 horas del parto reduce la muerte por sangrado." },
      magnesio: { effect: "harmful", feedback: "El magnesio relaja el útero y empeora la atonía." },
      antihipertensivo: { effect: "harmful", feedback: "Bajar la presión en una paciente que sangra agrava el shock." }
    },
    diagnosis: { correct: "Hemorragia posparto por atonía uterina", wrong: ["Retención de placenta", "Desgarro cervical", "Inversión uterina"], explanation: "Útero blando y aumentado de tamaño tras un parto con factores de riesgo (macrosomía, trabajo prolongado)." },
    teaching: "Hemorragia posparto, las 4 T: tono, trauma, tejido y trombina. La atonía es la más frecuente: masaje, oxitocina, fluidos y ácido tranexámico."
  },
  {
    id: "ectopico",
    title: "Dolor pélvico y mareo",
    level: 2,
    careers: ALL,
    patient: { name: "Paola", age: 26, sex: "F", complaint: "Dolor abdominal bajo intenso y mareo", story: "Retraso menstrual de 7 semanas y sangrado vaginal escaso. Le duele también el hombro derecho." },
    vitals: { bad: { hr: 135, sbp: 72, dbp: 44, rr: 26, spo2: 96, temp: 36.5 }, good: { hr: 90, sbp: 112, dbp: 70, rr: 18, spo2: 98, temp: 36.5 } },
    start: 45,
    decay: 1.2,
    results: {
      bhcg: "Positiva (3 200 mUI/mL).",
      eco_fast: "Abundante líquido libre en el fondo de saco de Douglas.",
      eco_obstetrica: "Útero vacío; masa anexial derecha.",
      hemograma: "Hemoglobina 8,4 g/dL."
    },
    physical: {
      cabeza: "Pálida, mareada al sentarse.",
      abdomen: "Abdomen distendido, doloroso con rebote (peritonismo), más en fosa ilíaca derecha.",
      extremidades: "Piel fría y sudorosa, pulso rápido y débil."
    },
    treatments: {
      fluidos: { effect: "key", feedback: "Reanimación con dos vías gruesas mientras se prepara la cirugía." },
      cirugia: { effect: "key", feedback: "Una paciente inestable con ectópico roto va directo a sala de operaciones." },
      tranexamico: { effect: "neutral", feedback: "No reemplaza el control quirúrgico del sangrado." },
      oxitocina: { effect: "neutral", feedback: "No actúa sobre una trompa rota." },
      paracetamol: { effect: "neutral", feedback: "El dolor importa, pero aquí el problema es el sangrado." }
    },
    diagnosis: { correct: "Embarazo ectópico roto", wrong: ["Apendicitis aguda", "Quiste ovárico roto", "Aborto incompleto"], explanation: "β-hCG positiva, útero vacío, masa anexial y hemoperitoneo con shock." },
    teaching: "Toda mujer en edad fértil con dolor abdominal: β-hCG. β-hCG positiva con útero vacío y líquido libre = ectópico roto hasta demostrar lo contrario. Si está inestable, cirugía."
  },
  {
    id: "acv",
    title: "No puede mover el brazo",
    level: 3,
    careers: MED_ENF,
    patient: { name: "Ernesto", age: 66, sex: "M", complaint: "No puede mover el brazo derecho y habla raro", story: "Empezó hace 1 hora frente a su familia. Hipertenso, con fibrilación auricular." },
    vitals: { bad: { hr: 104, sbp: 196, dbp: 108, rr: 20, spo2: 94, temp: 36.7 }, good: { hr: 84, sbp: 168, dbp: 94, rr: 16, spo2: 97, temp: 36.7 } },
    start: 60,
    decay: 0.9,
    results: {
      glucosa: "126 mg/dL (descarta hipoglucemia).",
      tac_cerebral: "Sin sangrado. Sin signos extensos de infarto establecido.",
      ecg: "Fibrilación auricular.",
      coagulacion: "INR 1,1."
    },
    physical: {
      cabeza: "Desviación de la comisura labial a la izquierda (parálisis facial derecha). Habla con dificultad (afasia).",
      torax: "Ruidos cardíacos arrítmicos (fibrilación auricular).",
      extremidades: "No puede levantar el brazo derecho; fuerza disminuida en la pierna derecha."
    },
    treatments: {
      trombolisis: { effect: "key", requires: "tac_cerebral", requiresFeedback: "¡Nunca trombolices sin TAC! Hay que descartar una hemorragia primero.", feedback: "Dentro de las 4,5 horas y sin sangrado, la alteplasa mejora el pronóstico." },
      antihipertensivo: { effect: "helpful", feedback: "Para trombolizar, la PA debe estar por debajo de 185/110." },
      aspirina: { effect: "neutral", feedback: "Se usa en el ACV isquémico, pero no en las 24 horas posteriores a la trombólisis." },
      heparina: { effect: "harmful", feedback: "Anticoagular en la fase aguda aumenta el riesgo de transformación hemorrágica." },
      dextrosa: { effect: "harmful", feedback: "La hiperglucemia empeora el pronóstico del ACV." },
      oxigeno: { effect: "neutral", feedback: "Solo si la SpO₂ es menor de 94 %." }
    },
    diagnosis: { correct: "ACV isquémico", wrong: ["ACV hemorrágico", "Hipoglucemia", "Parálisis de Todd"], explanation: "Déficit focal súbito con TAC sin sangrado y glucosa normal." },
    teaching: "ACV: hora de inicio, glucosa capilar y TAC sin contraste urgente. Si no hay sangrado y está en ventana, trombólisis (PA < 185/110). Valorar trombectomía si hay oclusión de un vaso grande."
  },
  {
    id: "neumotorax",
    title: "Accidente de moto",
    level: 3,
    careers: MED_ENF,
    patient: { name: "Kevin", age: 22, sex: "M", complaint: "Golpe en el tórax en un accidente de moto y falta de aire", story: "Hemitórax izquierdo sin murmullo vesicular y timpánico, tráquea desviada a la derecha, venas del cuello ingurgitadas." },
    vitals: { bad: { hr: 145, sbp: 68, dbp: 40, rr: 38, spo2: 78, temp: 36.3 }, good: { hr: 96, sbp: 116, dbp: 72, rr: 20, spo2: 96, temp: 36.5 } },
    start: 40,
    decay: 1.8,
    results: {
      rx_torax: "Neumotórax izquierdo masivo con desviación del mediastino. Ojo: este diagnóstico es clínico, no había que esperar la placa.",
      eco_fast: "Ausencia de deslizamiento pleural izquierdo."
    },
    physical: {
      cabeza: "Tráquea desviada a la derecha. Venas del cuello ingurgitadas.",
      torax: "Hemitórax izquierdo sin murmullo vesicular, timpánico a la percusión, no se expande.",
      extremidades: "Piel fría y cianótica."
    },
    treatments: {
      descompresion: { effect: "key", feedback: "Aguja en el 2.º espacio intercostal (línea medioclavicular) o en el 4.º–5.º (línea axilar media); luego tubo de tórax." },
      oxigeno: { effect: "key", feedback: "Oxígeno a alto flujo en todo paciente traumatizado con hipoxemia." },
      fluidos: { effect: "helpful", feedback: "Ayudan a la precarga mientras se descomprime." },
      cirugia: { effect: "neutral", feedback: "Primero se descomprime; después se coloca el tubo de tórax." }
    },
    diagnosis: { correct: "Neumotórax a tensión", wrong: ["Taponamiento cardíaco", "Contusión pulmonar", "Hemotórax masivo"], explanation: "Ausencia de murmullo, timpanismo, tráquea desviada, ingurgitación yugular e hipotensión." },
    teaching: "Neumotórax a tensión: diagnóstico clínico y descompresión inmediata. Esperar la radiografía puede costar la vida."
  },
  {
    id: "reaccion-transfusional",
    title: "Escalofríos en la transfusión",
    level: 2,
    careers: MED_ENF,
    patient: { name: "Teresa", age: 55, sex: "F", complaint: "Escalofríos y dolor lumbar a los 10 minutos de iniciar una transfusión", story: "Hospitalizada, recibe un paquete globular por anemia. Ahora tiene fiebre, ansiedad y orina oscura." },
    vitals: { bad: { hr: 128, sbp: 82, dbp: 50, rr: 26, spo2: 93, temp: 39.2 }, good: { hr: 88, sbp: 120, dbp: 74, rr: 18, spo2: 97, temp: 37.4 } },
    start: 50,
    decay: 1.2,
    results: {
      orina: "Hemoglobinuria.",
      hemograma: "Signos de hemólisis: LDH elevada y bilirrubina indirecta alta.",
      coagulacion: "Tiempos prolongados (riesgo de coagulación intravascular)."
    },
    physical: {
      cabeza: "Ansiosa, refiere sensación de muerte inminente. Escleras ligeramente amarillas.",
      abdomen: "Dolor lumbar bilateral a la puñopercusión.",
      extremidades: "Escalofríos, enrojecimiento en el sitio de la vía. Orina oscura en la bolsa colectora."
    },
    treatments: {
      detener_transfusion: { effect: "key", feedback: "Ante cualquier reacción, lo primero es detener la transfusión y mantener la vía con suero fisiológico." },
      fluidos: { effect: "key", feedback: "Mantener una buena diuresis protege al riñón de la hemoglobina libre." },
      paracetamol: { effect: "helpful", feedback: "Controla la fiebre." },
      oxigeno: { effect: "helpful", feedback: "Corrige la leve hipoxemia." },
      antihistaminico: { effect: "neutral", feedback: "Sirve en reacciones alérgicas leves, no en las hemolíticas." }
    },
    diagnosis: { correct: "Reacción transfusional hemolítica aguda", wrong: ["Reacción febril no hemolítica", "Sobrecarga circulatoria por transfusión", "Sepsis por catéter"], explanation: "Fiebre, dolor lumbar, hipotensión y hemoglobinuria minutos después de iniciar la transfusión." },
    scene: { transfusion: true },
    teaching: "Reacción transfusional: detener, mantener la vía, verificar identidad y grupo, avisar al banco de sangre y enviar la bolsa. La causa más frecuente es un error de identificación."
  }
];

export const getCase = (id: string) => CASES.find((c) => c.id === id)!;
