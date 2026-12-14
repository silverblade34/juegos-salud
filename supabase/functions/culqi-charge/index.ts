// Edge Function (Deno): crea el cargo en Culqi y acredita créditos.
// Variables: CULQI_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
//
// TODO(culqi): completar cuando la cuenta Culqi esté aprobada.
//  1. Verificar el usuario con el JWT del header Authorization.
//  2. Leer el paquete desde `credit_packages` (nunca confiar en el monto del cliente).
//  3. Insertar `payments` (pending) y crear el cargo en la API de Culqi con el token,
//     monto en céntimos, moneda PEN y el email del usuario, según la documentación vigente.
//  4. Si el cargo es exitoso: marcar `paid` y llamar `credit_wallet(user, credits + bonus, 'Recarga', charge_id)`.
//  5. Responder solo el estado; nunca devolver datos de tarjeta.
// Crear también `culqi-webhook` que valide la firma/origen del evento y repita el paso 4
// (credit_wallet es idempotente por `ref`).

Deno.serve(() => new Response(JSON.stringify({ error: "not_implemented" }), { status: 501, headers: { "content-type": "application/json" } }));
