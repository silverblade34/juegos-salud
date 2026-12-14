import type { CareerId } from "@/core/content/schema";
import { getSpecimen } from "@/features/histology/specimens";

/**
 * Casos clínicos: un paciente, una o varias láminas, un diagnóstico.
 * El estudiante mira cada lámina en el microscopio y decide con la suma de hallazgos.
 */
export interface ClinicalCase {
  id: string;
  title: string;
  /** Historia breve del paciente */
  story: string;
  slides: { specimenId: string; label: string }[];
  question: string;
  options: string[];
  /** Índice de la opción correcta */
  answer: number;
  explanation: string;
  careers: CareerId[];
  level: 1 | 2 | 3;
}

const LAB: CareerId[] = ["laboratorio-clinico", "tecnologia-medica", "medicina"];

export const ALL_CASES: ClinicalCase[] = [
  {
    id: "malaria-vivax",
    title: "Fiebre al volver de la selva",
    story: "Varón de 28 años, regresa de Iquitos hace 2 semanas. Fiebre cada 48 horas con escalofríos y sudoración. Esplenomegalia leve.",
    slides: [{ specimenId: "plasmodium-vivax", label: "Gota delgada" }],
    question: "¿Cuál es el diagnóstico más probable?",
    options: ["Malaria por Plasmodium vivax", "Malaria por Plasmodium falciparum", "Babesiosis", "Enfermedad de Chagas aguda"],
    answer: 0,
    explanation: "Eritrocitos parasitados agrandados, con granulaciones de Schüffner y trofozoítos ameboides: P. vivax, la especie más frecuente en la Amazonía peruana.",
    careers: [...LAB, "enfermeria", "biologia"],
    level: 2
  },
  {
    id: "malaria-falciparum",
    title: "Fiebre grave en un viajero",
    story: "Mujer de 35 años, minera en Madre de Dios. Fiebre alta, confusión y orina oscura desde hace 3 días.",
    slides: [{ specimenId: "plasmodium", label: "Gota delgada" }],
    question: "¿Qué especie explica el cuadro?",
    options: ["Plasmodium falciparum", "Plasmodium vivax", "Plasmodium malariae", "Babesia microti"],
    answer: 0,
    explanation: "Anillos finos múltiples por eritrocito y gametocitos en banana son típicos de P. falciparum, responsable de la malaria grave.",
    careers: [...LAB, "enfermeria"],
    level: 2
  },
  {
    id: "mononucleosis",
    title: "Adolescente con dolor de garganta",
    story: "Estudiante de 17 años con fiebre, faringitis exudativa y adenopatías cervicales posteriores. Cansancio marcado desde hace 10 días.",
    slides: [{ specimenId: "linfocito-atipico", label: "Frotis de sangre periférica" }],
    question: "¿Qué sugiere el frotis?",
    options: ["Mononucleosis infecciosa (virus de Epstein-Barr)", "Leucemia linfoblástica aguda", "Faringitis estreptocócica", "Leucemia linfocítica crónica"],
    answer: 0,
    explanation: "Linfocitos reactivos grandes, con citoplasma basófilo abundante que abraza a los eritrocitos: típico de la mononucleosis.",
    careers: [...LAB, "enfermeria"],
    level: 1
  },
  {
    id: "ferropenica-gestante",
    title: "Gestante con cansancio",
    story: "Gestante de 26 semanas, palidez y cansancio. Hemoglobina 9.2 g/dL. No toma el suplemento de hierro con regularidad.",
    slides: [{ specimenId: "hipocromia", label: "Frotis de sangre periférica" }],
    question: "¿Qué tipo de anemia muestra el frotis?",
    options: ["Anemia ferropénica (microcítica hipocrómica)", "Anemia megaloblástica", "Anemia drepanocítica", "Esferocitosis hereditaria"],
    answer: 0,
    explanation: "Microcitos con palidez central amplia y algunos eliptocitos en lápiz: déficit de hierro, la anemia más común del embarazo.",
    careers: [...LAB, "obstetricia", "enfermeria", "nutricion"],
    level: 1
  },
  {
    id: "megaloblastica",
    title: "Adulto mayor con parestesias",
    story: "Mujer de 70 años, vegetariana estricta, con glositis, hormigueo en pies y anemia con VCM de 118 fL.",
    slides: [{ specimenId: "macrocitos", label: "Frotis de sangre periférica" }],
    question: "¿Cuál es el diagnóstico más probable?",
    options: ["Anemia megaloblástica por déficit de vitamina B12", "Anemia ferropénica", "Anemia por enfermedad crónica", "Talasemia menor"],
    answer: 0,
    explanation: "Macro-ovalocitos y neutrófilos hipersegmentados (más de 5 lóbulos) son el sello de la anemia megaloblástica.",
    careers: [...LAB, "nutricion", "enfermeria"],
    level: 2
  },
  {
    id: "drepanocitica",
    title: "Crisis de dolor en un niño",
    story: "Niño de 8 años, hijo de padres afrodescendientes, con dolor óseo intenso, ictericia leve y antecedente de crisis similares.",
    slides: [{ specimenId: "drepanocito", label: "Frotis de sangre periférica" }],
    question: "¿Qué hemoglobinopatía sospechas?",
    options: ["Anemia drepanocítica (HbS)", "Talasemia mayor", "Esferocitosis hereditaria", "Déficit de G6PD"],
    answer: 0,
    explanation: "Eritrocitos en hoz por polimerización de la hemoglobina S; causan crisis vasooclusivas dolorosas.",
    careers: [...LAB, "enfermeria"],
    level: 1
  },
  {
    id: "lma",
    title: "Hematomas sin causa",
    story: "Varón de 45 años con fatiga, fiebre, equimosis y sangrado de encías. Leucocitos 68 000/µL, plaquetas 22 000/µL.",
    slides: [{ specimenId: "mieloblasto", label: "Frotis de sangre periférica" }],
    question: "¿Qué hallazgo orienta el diagnóstico?",
    options: ["Mieloblastos con bastones de Auer: leucemia mieloide aguda", "Linfocitos reactivos: infección viral", "Neutrofilia con granulación tóxica: sepsis", "Linfocitos maduros con sombras: LLC"],
    answer: 0,
    explanation: "Los bastones de Auer son exclusivos de la línea mieloide y confirman el origen de los blastos en la LMA.",
    careers: LAB,
    level: 3
  },
  {
    id: "plomo",
    title: "Trabajador de baterías",
    story: "Varón de 40 años que recicla baterías. Dolor abdominal cólico, anemia leve y línea gris en encías.",
    slides: [{ specimenId: "punteado-basofilo", label: "Frotis de sangre periférica" }],
    question: "¿Qué hallazgo apoya la sospecha?",
    options: ["Punteado basófilo: intoxicación por plomo", "Cuerpos de Howell-Jolly: asplenia", "Esquistocitos: microangiopatía", "Esferocitos: hemólisis autoinmune"],
    answer: 0,
    explanation: "El plomo inhibe la pirimidina 5'-nucleotidasa y deja agregados de ARN ribosomal visibles como punteado basófilo.",
    careers: [...LAB, "enfermeria"],
    level: 2
  },
  {
    id: "pielonefritis",
    title: "Fiebre y dolor lumbar",
    story: "Mujer de 24 años con fiebre de 39 °C, escalofríos, dolor lumbar derecho y disuria. Puño percusión positiva.",
    slides: [
      { specimenId: "leucocitos-orina", label: "Sedimento: campo general" },
      { specimenId: "cilindro-leucocitario", label: "Sedimento: cilindros" }
    ],
    question: "Con ambos hallazgos, ¿cuál es el diagnóstico?",
    options: ["Pielonefritis aguda", "Cistitis aguda no complicada", "Glomerulonefritis postestreptocócica", "Litiasis renal"],
    answer: 0,
    explanation: "La piuria indica infección; el cilindro leucocitario demuestra que se origina en el riñón, lo que distingue la pielonefritis de la cistitis.",
    careers: [...LAB, "enfermeria", "obstetricia"],
    level: 2
  },
  {
    id: "glomerulonefritis",
    title: "Orina color coca-cola",
    story: "Niño de 9 años con edema palpebral, hipertensión y orina oscura. Tuvo faringitis hace 2 semanas.",
    slides: [
      { specimenId: "hematies-orina", label: "Sedimento: hematíes" },
      { specimenId: "cilindro-hematico", label: "Sedimento: cilindros" }
    ],
    question: "¿Qué diagnóstico explica el sedimento?",
    options: ["Glomerulonefritis postestreptocócica", "Infección urinaria baja", "Litiasis renal", "Síndrome nefrótico por cambios mínimos"],
    answer: 0,
    explanation: "Hematíes dismórficos y cilindros hemáticos indican sangrado de origen glomerular, típico del síndrome nefrítico.",
    careers: [...LAB, "enfermeria"],
    level: 3
  },
  {
    id: "litiasis",
    title: "Cólico renal",
    story: "Varón de 50 años con dolor lumbar intenso que irradia a la ingle, antecedente de gota y orina ácida.",
    slides: [{ specimenId: "acido-urico", label: "Sedimento urinario" }],
    question: "¿Qué cristal se observa?",
    options: ["Ácido úrico", "Oxalato de calcio", "Fosfato amónico magnésico", "Cistina"],
    answer: 0,
    explanation: "Cristales romboidales amarillo-ámbar en orina ácida: ácido úrico, relacionado con gota y litiasis úrica.",
    careers: [...LAB, "enfermeria", "farmacia"],
    level: 2
  },
  {
    id: "vaginosis",
    title: "Flujo con mal olor",
    story: "Mujer de 30 años con flujo grisáceo homogéneo y olor a pescado que aumenta tras las relaciones. pH vaginal 5.0.",
    slides: [{ specimenId: "celulas-clave", label: "Citología / frotis vaginal" }],
    question: "¿Cuál es el diagnóstico?",
    options: ["Vaginosis bacteriana", "Candidiasis vulvovaginal", "Tricomoniasis", "Flora normal"],
    answer: 0,
    explanation: "Las células clave (bordes cubiertos de cocobacilos) son un criterio de Amsel para la vaginosis bacteriana por Gardnerella.",
    careers: ["obstetricia", "medicina", "laboratorio-clinico", "tecnologia-medica"],
    level: 1
  },
  {
    id: "candidiasis",
    title: "Prurito vulvar intenso",
    story: "Gestante de 22 años con prurito vulvar y flujo blanco grumoso, sin mal olor. Recibió antibióticos hace una semana.",
    slides: [{ specimenId: "candida-pap", label: "Citología cervicovaginal" }],
    question: "¿Qué agente identificas?",
    options: ["Candida (levaduras y pseudohifas)", "Trichomonas vaginalis", "Gardnerella vaginalis", "Virus del papiloma humano"],
    answer: 0,
    explanation: "Pseudohifas que atraviesan las células escamosas ('en brocheta'): candidiasis, frecuente en el embarazo y tras antibióticos.",
    careers: ["obstetricia", "medicina", "laboratorio-clinico", "tecnologia-medica", "enfermeria"],
    level: 1
  },
  {
    id: "tricomoniasis",
    title: "Flujo espumoso",
    story: "Mujer de 27 años con flujo amarillo verdoso espumoso, ardor y cérvix en fresa. Su pareja tiene disuria.",
    slides: [
      { specimenId: "trichomonas-pap", label: "Citología cervicovaginal" },
      { specimenId: "trichomonas", label: "Sedimento urinario" }
    ],
    question: "¿Cuál es el agente causal?",
    options: ["Trichomonas vaginalis", "Candida albicans", "Neisseria gonorrhoeae", "Gardnerella vaginalis"],
    answer: 0,
    explanation: "Protozoo piriforme flagelado visible en la citología y en el sedimento; es una ITS, por eso se trata también a la pareja.",
    careers: ["obstetricia", "medicina", "laboratorio-clinico", "tecnologia-medica"],
    level: 2
  },
  {
    id: "vph",
    title: "Papanicolaou de control",
    story: "Mujer de 32 años, asintomática, acude a su Papanicolaou anual. Nunca se vacunó contra el VPH.",
    slides: [{ specimenId: "coilocitos", label: "Citología cervicovaginal" }],
    question: "¿Qué hallazgo reportarías?",
    options: ["Coilocitos compatibles con infección por VPH (LSIL)", "Células clave", "Citología atrófica normal", "Pseudohifas de Candida"],
    answer: 0,
    explanation: "Halo perinuclear claro con núcleo agrandado e irregular: efecto citopático del VPH, lesión intraepitelial de bajo grado.",
    careers: ["obstetricia", "medicina", "laboratorio-clinico", "tecnologia-medica"],
    level: 2
  },
  {
    id: "tuberculosis",
    title: "Tos de más de 15 días",
    story: "Varón de 33 años con tos productiva de 3 semanas, sudoración nocturna y baja de peso. Vive en un ambiente hacinado.",
    slides: [{ specimenId: "baar", label: "Baciloscopía de esputo" }],
    question: "¿Cuál es el resultado de la baciloscopía?",
    options: ["Positiva: bacilos ácido-alcohol resistentes", "Cocos gram positivos en racimos", "Diplococos gram positivos lanceolados", "Negativa"],
    answer: 0,
    explanation: "Bacilos rojos sobre fondo azul con Ziehl-Neelsen: BAAR positivo, compatible con tuberculosis pulmonar. Todo sintomático respiratorio debe tener baciloscopía.",
    careers: [...LAB, "enfermeria", "biologia"],
    level: 1
  },
  {
    id: "neumonia",
    title: "Fiebre y dolor pleurítico",
    story: "Varón de 65 años con fiebre súbita, escalofrío, dolor torácico al respirar y esputo herrumbroso.",
    slides: [{ specimenId: "neumococo", label: "Gram de esputo" }],
    question: "¿Qué agente sugiere la tinción de Gram?",
    options: ["Streptococcus pneumoniae", "Staphylococcus aureus", "Mycobacterium tuberculosis", "Klebsiella pneumoniae"],
    answer: 0,
    explanation: "Diplococos gram positivos lanceolados con neutrófilos: neumococo, la causa más común de neumonía adquirida en la comunidad.",
    careers: [...LAB, "enfermeria"],
    level: 2
  },
  {
    id: "gonorrea",
    title: "Secreción uretral purulenta",
    story: "Varón de 22 años con secreción uretral amarillenta abundante y disuria, 4 días después de una relación sin protección.",
    slides: [{ specimenId: "neisseria", label: "Gram de secreción uretral" }],
    question: "¿Qué observas en el Gram?",
    options: ["Diplococos gram negativos intracelulares: gonococo", "Bacilos gram negativos: E. coli", "Cocos gram positivos en cadenas", "Levaduras con pseudohifas"],
    answer: 0,
    explanation: "Diplococos gram negativos dentro de neutrófilos en un varón sintomático confirman gonorrea.",
    careers: [...LAB, "enfermeria", "obstetricia"],
    level: 2
  },
  {
    id: "amebiasis",
    title: "Diarrea con sangre",
    story: "Mujer de 40 años con deposiciones con moco y sangre, pujo y tenesmo. Consume agua sin hervir.",
    slides: [{ specimenId: "histolytica", label: "Examen directo de heces" }],
    question: "¿Qué parásito causa la disentería?",
    options: ["Entamoeba histolytica", "Entamoeba coli", "Giardia lamblia", "Balantidium coli"],
    answer: 0,
    explanation: "Solo E. histolytica fagocita eritrocitos: es el hallazgo que la distingue de las amebas comensales.",
    careers: [...LAB, "enfermeria", "biologia"],
    level: 2
  },
  {
    id: "giardiasis",
    title: "Niño con diarrea grasosa",
    story: "Niño de 5 años con diarrea pastosa, maloliente y flotante, distensión abdominal y baja de peso. Asiste a una guardería.",
    slides: [
      { specimenId: "giardia-trofozoito", label: "Directo con suero fisiológico" },
      { specimenId: "giardia-quiste", label: "Directo con lugol" }
    ],
    question: "¿Cuál es el diagnóstico?",
    options: ["Giardiasis", "Amebiasis intestinal", "Ascariasis", "Criptosporidiosis"],
    answer: 0,
    explanation: "Trofozoítos en pera con dos núcleos y quistes ovalados: Giardia, causa de malabsorción y esteatorrea en niños.",
    careers: [...LAB, "enfermeria", "nutricion"],
    level: 1
  },
  {
    id: "enterobiasis",
    title: "Prurito anal nocturno",
    story: "Niña de 6 años que se rasca la zona anal por las noches y duerme mal. Su hermano tiene los mismos síntomas.",
    slides: [{ specimenId: "enterobius", label: "Test de Graham" }],
    question: "¿Qué parásito identificas?",
    options: ["Enterobius vermicularis", "Ascaris lumbricoides", "Trichuris trichiura", "Hymenolepis nana"],
    answer: 0,
    explanation: "Huevos asimétricos, aplanados de un lado, en la cinta adhesiva perianal: oxiuros. Se trata a toda la familia.",
    careers: [...LAB, "enfermeria"],
    level: 1
  },
  {
    id: "ascariasis",
    title: "Niño con dolor abdominal",
    story: "Niño de 7 años de zona rural con dolor abdominal, hiporexia y bajo peso. Antecedente de expulsar un gusano por la boca.",
    slides: [{ specimenId: "ascaris-fertil", label: "Examen directo de heces" }],
    question: "¿Qué huevo observas?",
    options: ["Ascaris lumbricoides fértil", "Trichuris trichiura", "Uncinaria", "Taenia sp."],
    answer: 0,
    explanation: "Huevo ovalado con cubierta externa mamelonada: Ascaris, el helminto intestinal más frecuente.",
    careers: [...LAB, "enfermeria", "biologia"],
    level: 1
  },
  {
    id: "chagas",
    title: "Picadura de chinche",
    story: "Agricultor de 30 años de Arequipa con fiebre y edema palpebral unilateral (signo de Romaña) tras dormir en casa de adobe.",
    slides: [{ specimenId: "trypanosoma-cruzi", label: "Frotis de sangre (Giemsa)" }],
    question: "¿Qué parásito circula en sangre?",
    options: ["Trypanosoma cruzi", "Leishmania", "Plasmodium vivax", "Microfilaria"],
    answer: 0,
    explanation: "Tripomastigotes en forma de C con cinetoplasto grande: enfermedad de Chagas aguda, transmitida por triatomas.",
    careers: [...LAB, "biologia", "enfermeria"],
    level: 2
  },
  {
    id: "anemia-hemolitica",
    title: "Ictericia y anemia en un joven",
    story: "Varón de 19 años con ictericia intermitente, esplenomegalia y antecedente familiar de cálculos biliares a edad temprana.",
    slides: [{ specimenId: "esferocito", label: "Frotis de sangre periférica" }],
    question: "¿Qué alteración muestra el frotis?",
    options: ["Esferocitos: esferocitosis hereditaria", "Codocitos: talasemia", "Drepanocitos: anemia falciforme", "Eliptocitos: eliptocitosis"],
    answer: 0,
    explanation: "Eritrocitos pequeños, densos y sin palidez central: esferocitos, destruidos en el bazo.",
    careers: LAB,
    level: 2
  }
];

/** Solo los casos cuyas láminas existen en la biblioteca de muestras */
export const CASES: ClinicalCase[] = ALL_CASES.filter((c) => c.slides.every((s) => !!getSpecimen(s.specimenId)));
