# SaludPlay

Juegos educativos para estudiantes de ciencias de la salud. PWA instalable, juegos individuales y grupales, salas online por link y billetera de créditos.

## Arrancar

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests del motor
npm run build      # build de producción + service worker
```

Sin variables de entorno la app corre en **modo local**:
- las salas funcionan entre **pestañas del mismo navegador** (abre el link de la sala en otra pestaña para simular otro jugador);
- la billetera es de **demostración** (las recargas no cobran).

Para salas entre celulares y cobros reales, copia `.env.example` a `.env.local` y completa Supabase y Culqi (ver abajo).

## Arquitectura

```
src/
  app/                 router, shell, avisos de instalación y actualización PWA
  core/                lógica sin UI, reutilizable por todos los juegos
    content/           esquema Zod de packs/preguntas, carreras, registro de packs
    games/             tipo GameDefinition + registro del catálogo
    rooms/             protocolo de salas (anfitrión con autoridad), transportes
                       BroadcastChannel (local) y Supabase Realtime (online)
    billing/           precios, billetera (demo local), checkout Culqi
    identity/          perfil e identidad de sala (invitados con apodo)
    rng.ts             azar con semilla (partidas reproducibles y sincronizables)
  features/            pantallas: catálogo, salas, créditos, histología (muestras + ocular)
  games/
    medipolis/         MediPolis (tablero de propiedades, solo/bots, local y sala): motor puro (engine.ts) + UI
    microscope/        Microscopio 3D (three.js) + desafío + atlas
    guardia/           Guardia: casos clínicos contrarreloj (solo o cooperativo); cases.ts = catálogo de exámenes/tratamientos + 13 casos
  content/packs/       packs curados en JSON
  ui/                  componentes base (botones, modal, opciones)
supabase/
  migrations/          tablas, RLS, create_room (cobro atómico), credit_wallet (idempotente), claim_daily_bonus, spend_credits
  functions/           culqi-charge (pendiente de credenciales)
legacy/                boceto original de HemaPlay
```

### Agregar un juego nuevo
1. Crear `src/games/<id>/` con un componente que reciba `GameProps`.
2. Si es grupal, escribir la lógica como reducer puro `(estado, acción) => estado` con `Rng` dentro del estado (ver `games/medipolis/engine.ts`). En sala, el anfitrión ejecuta el reducer y publica el estado; los demás envían acciones.
3. Registrarlo en `src/core/games/registry.ts` con `modes`, jugadores, carreras, `accent`, portada SVG de respaldo y `coverImage`.
4. Portada 3D: agregar su escena en `src/features/catalog/dev/CoverStudio.tsx`, abrir `http://localhost:5173/dev/portadas` (solo en desarrollo) y pulsar "Capturar y guardar". Se escribe `public/covers/<id>.webp` (~30–60 KB). Así el home muestra renders 3D sin cargar three.js.
El catálogo, la sala por link y el cobro de créditos funcionan sin más cambios.

### Huesos 3D (Osteo Cards)
- Mallas reales de **BodyParts3D** (© 2008 Life Science Integrated Database Center, licencia CC BY-SA 2.1 JP; el crédito se muestra en el menú del juego). Se usan los huesos del lado derecho; el izquierdo se obtiene en espejo.
- `public/models/huesos/*.glb`: 23 huesos (cráneo armado con 20 huesos tocables) y 5 regiones armadas para Explorar (columna completa, caja torácica, pelvis, miembro superior e inferior; cada hueso es tocable, nombres en `src/games/osteo/assemblies.ts`), ~2 MB en total, simplificados y comprimidos con meshopt. El service worker los guarda al primer uso.
- Para regenerarlos o agregar huesos, en una carpeta temporal: descargar los STL (`scripts/osteo/ids.txt` lista los ids FMA del repositorio `Kevin-Mattheus-Moerman/BodyParts3D`) en `stl/<nombre>.stl`, instalar `@gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer` y correr `node convert.mjs stl glb` (huesos sueltos) y `node regions.mjs stl glb` (regiones armadas).
- Accidentes óseos: `src/games/osteo/bones.ts` (nombres, nivel, vista, explicación) y `positions.ts` (coordenadas en mm). Las coordenadas se calculan desde la geometría con reglas anatómicas (`scripts/osteo/rules.mjs` + `landmarks.mjs`: puntos extremos, centros de agujeros, uniones de suturas) y se revisan en `http://localhost:5173/dev/huesos`, donde también se puede tocar el modelo para corregir un punto.

### Agregar contenido
Crear un JSON en `src/content/packs/` que cumpla el esquema de `core/content/schema.ts`. Se valida al cargar. Los packs generados desde PDF (fase siguiente) usarán el mismo esquema.

## Salas y créditos (producción)

1. Crear proyecto en Supabase, aplicar `supabase/migrations/0001_init.sql`, activar Auth (Google, enlace mágico y **anonymous sign-ins** para invitados).
2. Poner `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en `.env.local`. Con eso las salas usan Supabase Realtime y `create_room` cobra créditos en el servidor.
3. Culqi: cuando aprueben la cuenta, completar `openCulqiCheckout` en `src/core/billing/checkout.ts` y la Edge Function `supabase/functions/culqi-charge` (pasos detallados en los comentarios). La llave secreta solo vive en la Edge Function.
4. El saldo solo se acredita desde el servidor (`credit_wallet`, idempotente por id de cargo). El cliente nunca decide su saldo.

Pendiente para producción: login con Supabase Auth en la UI, billetera leída desde Supabase en lugar del store local, y validar en el servidor que solo miembros de la sala envíen acciones (hoy la autoridad es el dispositivo anfitrión).

## Precios por defecto
`src/core/billing/pricing.ts` (y la tabla `credit_packages`): S/5 = 5, S/10 = 12, S/20 = 25, S/50 = 65 créditos. Sala online = 3 créditos por 24 h con revanchas; 1 sala gratis por semana; mismo dispositivo gratis.
