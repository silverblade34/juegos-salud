import { lazy } from "react";
import type { GameDefinition } from "./types";
import { BoardCover, BonesCover, CaseCover, MicroscopeCover, QuizCover } from "@/features/catalog/covers";

/**
 * Catálogo de juegos. Agregar un juego nuevo = crear su carpeta en src/games/<id>
 * y registrarlo aquí. El hub, las salas y el cobro funcionan sin más cambios.
 */
export const GAMES: GameDefinition[] = [
  {
    id: "medipolis",
    title: "MediPolis",
    tagline: "Carrera de preguntas por el hospital",
    description:
      "Tira el dado y responde la pregunta de la casilla donde caes: si aciertas te quedas, si fallas giras la ruleta de complicaciones (retroceder, perder turno, volver al refugio…). Gana quien llega primero al Alta médica. Cada color de casilla pregunta sobre un tema del pack que elijas, para cualquier carrera. Juega solo contra bots, en el mismo dispositivo o en una sala online.",
    modes: ["solo", "group"],
    minPlayers: 1,
    roomMinPlayers: 2,
    maxPlayers: 4,
    careers: "all",
    usesPacks: true,
    status: "available",
    coverImage: "/covers/medipolis.webp",
    accent: "#2dd4bf",
    Cover: BoardCover,
    Component: lazy(() => import("@/games/medipolis/MediPolisGame")),
    LocalSetup: lazy(() => import("@/games/medipolis/Setup"))
  },
  {
    id: "microscopio",
    title: "Microscopio",
    tagline: "Reconoce la muestra en el ocular",
    description:
      "Microscopio 3D con objetivos de 10x, 40x y 100x. Más de 100 muestras de hematología, parasitología, uroanálisis, microbiología, histología y citología, filtradas por carrera. Desafío, casos clínicos y atlas.",
    modes: ["solo"],
    minPlayers: 1,
    maxPlayers: 1,
    careers: ["laboratorio-clinico", "tecnologia-medica", "medicina", "enfermeria", "obstetricia", "farmacia", "biologia", "odontologia", "veterinaria", "nutricion", "terapia-fisica"],
    usesPacks: false,
    status: "available",
    direct: true,
    coverImage: "/covers/microscopio.webp",
    accent: "#2dd4bf",
    Cover: MicroscopeCover,
    Component: lazy(() => import("@/games/microscope/MicroscopeGame"))
  },
  {
    id: "osteo-cards",
    title: "Osteo Cards 3D",
    tagline: "Huesos en 3D con repetición espaciada",
    description:
      "Huesos reales escaneados en 3D: gíralos, toca el accidente óseo que se pide e identifica cada hueso del cráneo. 23 huesos y 170 accidentes con repaso espaciado, práctica rápida, modo explorar y duelo en línea por turnos: compartes la sala por link y tu rival entra gratis.",
    modes: ["solo", "group"],
    minPlayers: 1,
    roomMinPlayers: 2,
    maxPlayers: 2,
    careers: ["medicina", "terapia-fisica", "enfermeria", "odontologia", "obstetricia", "tecnologia-medica", "biologia", "veterinaria"],
    usesPacks: false,
    status: "available",
    direct: true,
    coverImage: "/covers/osteo-cards.webp",
    accent: "#f59e0b",
    Cover: BonesCover,
    Component: lazy(() => import("@/games/osteo/OsteoGame"))
  },
  {
    id: "trivia-en-vivo",
    title: "Trivia en vivo",
    tagline: "Proyector y celulares como mandos",
    description: "Una pantalla muestra la pregunta y cada uno responde desde su celular. Ideal para clase o grupo de estudio.",
    modes: ["group"],
    minPlayers: 2,
    maxPlayers: 40,
    careers: "all",
    usesPacks: true,
    status: "soon",
    coverImage: "/covers/trivia-en-vivo.webp",
    accent: "#8b5cf6",
    Cover: QuizCover
  },
  {
    id: "guardia",
    title: "Guardia",
    tagline: "Caso clínico contrarreloj",
    description:
      "Llegan pacientes graves con signos vitales que cambian según lo que hagas. Pide exámenes, trata y diagnostica antes de que se descompensen: cada decisión consume minutos. 13 casos de emergencia, obstetricia y hospitalización. Solo o en equipo cooperativo por turnos.",
    modes: ["solo", "group"],
    minPlayers: 1,
    roomMinPlayers: 2,
    maxPlayers: 4,
    careers: ["medicina", "enfermeria", "obstetricia"],
    usesPacks: false,
    status: "available",
    coverImage: "/covers/guardia.webp",
    accent: "#38bdf8",
    Cover: CaseCover,
    solo: { label: "Guardia individual", blurb: "Atiende tú solo una guardia de 3 o 5 pacientes con el nivel que elijas." },
    local: { blurb: "Equipo cooperativo: se turnan las decisiones pasando el celular. Funciona sin conexión." },
    Component: lazy(() => import("@/games/guardia/GuardiaGame")),
    LocalSetup: lazy(() => import("@/games/guardia/Setup"))
  }
];

export const getGame = (id: string) => GAMES.find((g) => g.id === id);
