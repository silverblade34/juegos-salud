import { supabase } from "@/core/backend";
import type { CreditPackage } from "./pricing";

export type CheckoutResult = { kind: "demo" } | { kind: "pending" } | { kind: "done" } | { kind: "error"; message: string };

const CULQI_PUBLIC_KEY = import.meta.env.VITE_CULQI_PUBLIC_KEY as string | undefined;

/**
 * Flujo de recarga:
 *  1. El navegador abre el checkout de Culqi (Yape o tarjeta) y obtiene un token.
 *     Los datos de pago nunca pasan por nuestro servidor.
 *  2. Se envía { packageId, token } a la Edge Function `culqi-charge`, que lee el
 *     precio REAL desde la tabla `credit_packages`, crea el cargo con la llave
 *     secreta y acredita la billetera con `credit_wallet` (idempotente).
 *  3. El webhook de Culqi (`culqi-webhook`) confirma de nuevo como respaldo.
 * Sin backend configurado la app usa modo demo (créditos de prueba, sin cobro).
 */
export async function startCheckout(pkg: CreditPackage): Promise<CheckoutResult> {
  if (!supabase) return { kind: "demo" };
  if (!CULQI_PUBLIC_KEY) return { kind: "error", message: "Pagos aún no habilitados: falta configurar Culqi." };

  try {
    const token = await openCulqiCheckout(pkg);
    if (!token) return { kind: "error", message: "Pago cancelado." };
    const { error } = await supabase.functions.invoke("culqi-charge", { body: { packageId: pkg.id, token } });
    if (error) return { kind: "error", message: "No se pudo completar el pago. No se realizó ningún cobro." };
    return { kind: "pending" };
  } catch (e) {
    return { kind: "error", message: (e as Error).message };
  }
}

/**
 * TODO(culqi): integrar Culqi Checkout cuando la cuenta esté aprobada.
 * Cargar el script oficial de Culqi, configurarlo con CULQI_PUBLIC_KEY, monto en
 * céntimos (pkg.pricePen * 100), moneda PEN y métodos habilitados (tarjeta, Yape),
 * y resolver esta promesa con el token que devuelve. Seguir la documentación
 * vigente de Culqi para la versión del checkout que te habiliten.
 */
async function openCulqiCheckout(_pkg: CreditPackage): Promise<string | null> {
  throw new Error("El checkout de Culqi aún no está integrado.");
}
