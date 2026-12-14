/** Fuente única de precios. Se replica en la tabla `credit_packages` / `app_settings`
 *  de Supabase, que es la que manda en producción (el cliente solo muestra). */

export interface CreditPackage {
  id: string;
  credits: number;
  bonus: number;
  pricePen: number; // soles, IGV incluido
  highlight?: boolean;
}

export const CREDIT_PACKAGES: CreditPackage[] = [
  { id: "pack-5", credits: 5, bonus: 0, pricePen: 5 },
  { id: "pack-10", credits: 10, bonus: 2, pricePen: 10, highlight: true },
  { id: "pack-20", credits: 20, bonus: 5, pricePen: 20 },
  { id: "pack-50", credits: 50, bonus: 15, pricePen: 50 }
];

export const PRICES = {
  /** Crear una sala online de un juego grupal. Incluye revanchas durante 24 h. */
  groupRoom: 3,
  /** Una sesión individual: repaso o práctica (Osteo), desafío o caso clínico (Microscopio), partida contra bots */
  soloSession: 1,
  /** Partida grupal en el mismo dispositivo (pasando el celular) */
  localGroup: 1,
  /** Créditos de regalo al crear la cuenta (entrar con Google la primera vez) */
  welcomeCredits: 30,
  /** Créditos de regalo por cada día que entras a la plataforma (no se acumulan si no entras) */
  dailyBonus: 2,
  /** Salas online gratis por semana para que el grupo pruebe */
  freeRoomsPerWeek: 1,
  roomDurationHours: 24
} as const;

/** Saldo inicial de la billetera local (modo demo sin backend): se empieza en 0 y la
 *  cuenta demo recibe los créditos de bienvenida, igual que en producción. */
export const DEV_STARTING_CREDITS = 0;

export const formatPen = (n: number) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(n);
