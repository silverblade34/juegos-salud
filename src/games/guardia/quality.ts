/**
 * Calidad gráfica adaptable de la sala de guardia.
 * Arranca según el equipo y luego <PerformanceMonitor> la baja si caen los fps
 * (y la vuelve a subir, sin pasar del nivel inicial, si sobra rendimiento).
 */
export type Tier = 0 | 1 | 2;

export interface Quality {
  /** Resolución de render [mín, máx] respecto a los píxeles de la pantalla */
  dpr: [number, number];
  /** Tamaño del mapa de sombras de la luz principal; 0 = sin sombras proyectadas */
  shadowMap: number;
  /** Resolución de la sombra de contacto bajo la camilla */
  contact: number;
  antialias: boolean;
}

export const QUALITY: Record<Tier, Quality> = {
  0: { dpr: [1, 1], shadowMap: 0, contact: 256, antialias: false },
  1: { dpr: [1, 1.5], shadowMap: 1024, contact: 512, antialias: true },
  2: { dpr: [1, 2], shadowMap: 2048, contact: 1024, antialias: true }
};

export const TIER_NAME: Record<Tier, string> = { 0: "baja", 1: "media", 2: "alta" };

/** Nivel inicial según el equipo. `?calidad=0|1|2` lo fuerza (útil para comparar). */
export function initialTier(): Tier {
  const forced = new URLSearchParams(location.search).get("calidad");
  if (forced === "0" || forced === "1" || forced === "2") return Number(forced) as Tier;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  const touch = matchMedia("(pointer: coarse)").matches;
  if (memory <= 3 || cores <= 4) return 0;
  if (touch) return 1;
  return 2;
}

/** `?fps=1` muestra un contador de cuadros por segundo sobre la escena */
export const showFps = () => new URLSearchParams(location.search).has("fps");
