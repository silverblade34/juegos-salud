import type { ComponentType, LazyExoticComponent } from "react";
import type { CareerId } from "@/core/content/schema";
import type { RoomSession } from "@/core/rooms/types";

export type GameMode = "solo" | "group";

/** Jugador de una partida en este dispositivo (`bot` = controlado por la máquina) */
export interface LocalPlayer {
  id: string;
  name: string;
  bot?: boolean;
}

/** Opciones de partida que elige la pantalla de configuración (rondas, dificultad…) */
export type GameOptions = Record<string, string | number | boolean>;

/** Cómo se juega en este dispositivo: solo contra bots o en grupo pasando el celular */
export type LocalMode = "solo" | "local";

/** Props que recibe cualquier juego. Un juego grupal recibe `room` cuando se juega
 *  online; sin `room` se juega en el mismo dispositivo (pasando el celular). */
export interface GameProps {
  packId?: string;
  room?: RoomSession;
  localPlayers?: LocalPlayer[];
  options?: GameOptions;
  onExit: () => void;
}

export interface GameDefinition {
  id: string;
  title: string;
  tagline: string;
  description: string;
  modes: GameMode[];
  minPlayers: number;
  /** Mínimo para iniciar una sala online (por defecto minPlayers) */
  roomMinPlayers?: number;
  maxPlayers: number;
  careers: CareerId[] | "all";
  /** ¿Usa un pack de preguntas? (los que no, traen su propio contenido, ej. microscopio) */
  usesPacks: boolean;
  status: "available" | "soon";
  /** Abre el juego directo desde el catálogo (sin página de detalle): juegos individuales con su propio menú */
  direct?: boolean;
  /** Ilustración de respaldo (SVG, sin emojis) */
  Cover: ComponentType<{ className?: string }>;
  /** Render 3D de portada (public/covers, generado en /dev/portadas) */
  coverImage?: string;
  /** Color de acento de la portada */
  accent: string;
  Component?: LazyExoticComponent<ComponentType<GameProps>>;
  /** Cómo se presenta el modo individual en la página del juego (por defecto: contra bots) */
  solo?: { label: string; blurb: string };
  /** Cómo se presenta el modo en el mismo dispositivo */
  local?: { blurb: string };
  /** Componente de configuración para el modo local (nombres, personajes) */
  LocalSetup?: LazyExoticComponent<ComponentType<LocalSetupProps>>;
}

export interface LocalSetupProps {
  mode: LocalMode;
  packId?: string;
  onStart: (players: LocalPlayer[], options?: GameOptions) => void;
}
