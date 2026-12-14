# Plan de implementación — Plataforma de juegos educativos para Ciencias de la Salud

> Nombre de trabajo: **SaludPlay** (cámbialo cuando quieras).
> Punto de partida: `index.html` → **HemaPlay**, tablero de 28 casillas (Pregunta, Identifica, Desafío/ruleta, Descanso), 2–4 jugadores en el mismo dispositivo, personajes SVG, todo en un solo archivo con preguntas embebidas en el código.

---

## 1. Visión

Una web instalable (PWA) donde estudiantes de salud **juegan solos o en grupo** para estudiar, eligiendo:

1. **Su carrera** (Medicina, Enfermería, Obstetricia, Odontología, Farmacia, Nutrición, Tecnología Médica, Psicología…).
2. **Una plantilla de juego** (tablero, trivia en vivo, flashcards 3D, caso clínico…).
3. **Un contenido**: un pack ya hecho, o **uno propio generado desde su PDF / sílabo / tema**.

### La idea clave de arquitectura

**Separar el motor de juego (plantilla) del contenido (pack de preguntas).**
Un mismo pack alimenta todas las plantillas: subes el PDF de Hematología una vez y puedes jugarlo como tablero, trivia, flashcards o caso clínico. Así cada nueva plantilla multiplica el valor de todo el contenido existente.

```
PDF / sílabo / tema ──► Generador IA ──► Pack (JSON validado) ──┬─► Tablero (HemaPlay)
Packs curados por carrera ──────────────────────────────────────┼─► Trivia en vivo
                                                                ├─► Flashcards 3D
                                                                └─► Caso clínico, ECG, …
```

---

## 2. Stack recomendado

| Capa | Elección | Por qué |
|---|---|---|
| Frontend | **Vite + TypeScript + React** (o Svelte si prefieres algo más ligero) | Componentes reutilizables entre plantillas; el motor queda en TS puro y testeable |
| PWA | **vite-plugin-pwa (Workbox)** | Manifest, service worker, offline, instalación sin pasar por tiendas |
| Almacenamiento local | **IndexedDB** (vía `idb` o Dexie) | Packs, progreso y repetición espaciada offline |
| 3D | **`<model-viewer>`** al inicio; **three.js / react-three-fiber** cuando necesites hotspots interactivos complejos | model-viewer da rotación/zoom/AR casi gratis |
| Backend | **Supabase** (Auth, Postgres, Storage, Realtime, Edge Functions) | Un solo servicio cubre cuentas, salas multijugador en tiempo real y archivos |
| IA | **Claude API** desde una Edge Function (nunca la API key en el cliente). Sonnet 5.5 para generar, Haiku 5.5 para validaciones y tareas masivas | Lee PDFs directamente y devuelve JSON con esquema estructurado |
| Validación | **Zod** para el esquema de packs/preguntas | El mismo esquema valida IA, editor y juegos |
| Hosting | Vercel / Netlify / Cloudflare Pages | HTTPS (obligatorio para PWA) y deploy por rama |
| Tiendas (después) | **TWA con Bubblewrap** para Play Store; **Capacitor** para iOS | Reutiliza la misma PWA, sin reescribir |

### Estructura del repo (monorepo)

```
juegos-salud/
  apps/web/                 # hub, catálogo, perfil, editor, PWA
  packages/
    content-schema/         # tipos + Zod de Pack, Question, Asset
    engine-core/            # turnos, dados, puntajes, RNG con semilla, eventos
    templates/
      board/                # HemaPlay refactorizado
      live-quiz/
      flashcards-3d/
      clinical-case/
    ui/                     # botones, modales, personajes SVG, sonidos
  supabase/
    migrations/
    functions/generate-pack/
  content/packs/            # packs curados en JSON (versionados en git)
  public/models/            # .glb comprimidos (huesos, órganos)
```

---

## 3. Modelo de contenido

### Tipos de pregunta (todas las plantillas los entienden)

| Tipo | Ejemplo | Plantillas |
|---|---|---|
| `mcq` opción múltiple | "¿Qué hormona estimula la eritropoyesis?" | todas |
| `true_false` | "El eritrocito maduro tiene núcleo" | tablero, trivia |
| `identify_image` | "¿Qué célula es esta?" (imagen/SVG) | tablero (Identifica), flashcards |
| `identify_3d` | "Señala el trocánter mayor" (hotspot en modelo) | flashcards 3D |
| `match` emparejar | fármaco ↔ mecanismo | trivia, duelo |
| `order` ordenar | pasos de la cascada de coagulación | trivia, caso clínico |
| `cloze` completar | "La EPO se produce en el ___" | flashcards |
| `case` caso clínico ramificado | paciente → exámenes → diagnóstico | caso clínico |

### Esquema base (JSON)

```json
{
  "id": "hema-001",
  "type": "mcq",
  "career": ["medicina", "tecnologia-medica"],
  "subject": "Hematología",
  "topic": "Eritrocitos",
  "difficulty": 2,
  "bloom": "comprender",
  "prompt": "¿Qué hormona estimula la producción de glóbulos rojos?",
  "options": ["Eritropoyetina", "Insulina", "Tiroxina", "Cortisol"],
  "answer": 0,
  "explanation": "La EPO, producida principalmente en el riñón, estimula la médula ósea.",
  "source": { "packId": "hema-basico", "ref": "Cap. 3, pág. 41" },
  "media": null,
  "review": { "status": "verified", "by": "docente" }
}
```

Un **Pack** = metadatos (título, carrera, curso, autor, visibilidad, idioma, versión) + lista de preguntas + assets.

### Tablas principales (Postgres)

`profiles` (carrera, universidad, ciclo) · `packs` · `questions` (payload `jsonb`) · `assets` (modelos 3D, imágenes, audios) · `rooms` / `room_players` · `game_sessions` · `answers` (para analíticas y repetición espaciada) · `classes` / `class_members` (modo docente) · `reports` (reportar error en una pregunta).

---

## 4. Plantillas de juego

### Ya existente → refactorizar
- **Tablero (HemaPlay)**: casillas configurables por pack (Pregunta / Identifica / Desafío / Descanso), personajes temáticos por carrera (células para Hematología, huesos para Anatomía, pastillas para Farmacología…).

### Nuevas (ordenadas por valor / esfuerzo)
1. **Trivia en vivo** (estilo concurso): una pantalla anfitriona (proyector o laptop) + celulares como mandos, entran con código o QR. Ideal para clase y grupos de estudio.
2. **Flashcards 3D — Osteo Cards**: modelo 3D del hueso que se rota; el jugador identifica el hueso o toca el accidente óseo pedido (hotspot). Repetición espaciada (FSRS o SM-2) para que repita lo que falla. Modo "duelo" de 2 jugadores por velocidad.
3. **Caso clínico / "Guardia"**: llega un paciente con signos vitales que cambian con el tiempo; el jugador pide exámenes (cuestan tiempo/puntos), da diagnóstico y tratamiento. Narrativa ramificada. Muy útil para Medicina, Enfermería, Obstetricia.
4. **¿Quién soy?**: pistas progresivas de una enfermedad/fármaco/estructura; menos pistas = más puntos. Funciona genial en grupo.
5. **Etiqueta el diagrama**: arrastrar nombres sobre una lámina anatómica o histológica.
6. **Duelo de cartas de Farmacología**: cada carta es un fármaco con mecanismo, indicación e interacciones; combos e interacciones peligrosas restan vida.
7. **Escape room clínico cooperativo**: candados que se abren resolviendo preguntas del pack; todos en la misma sala online.
8. **Término del día**: reto diario corto + racha, para traer al usuario cada día.

### Ideas específicas por carrera
| Carrera | Juego |
|---|---|
| Enfermería | Cálculo de dosis y goteo contrarreloj; triaje por prioridades |
| Medicina / Tec. Médica | Lectura de ECG (identificar ritmo); auscultación (identificar ruidos cardíacos/pulmonares por audio) |
| Tec. Médica (laboratorio) | Microscopio virtual: identificar células, parásitos, cristales en láminas |
| Radiología | "¿Qué ves?" en radiografías y tomografías con hotspots |
| Odontología | Odontograma: identificar pieza dental y lesión |
| Nutrición | Arma el plato que cumpla requerimientos de un paciente |
| Obstetricia | Partograma y maniobras en orden correcto |
| Farmacia | Duelo de cartas de fármacos; interacciones |
| Psicología | Casos y criterios diagnósticos estilo "¿Quién soy?" |
| Terapia física | Músculos 3D: origen, inserción, acción |

---

## 5. Catálogo: juegos individuales vs grupales

El catálogo se divide en dos secciones, y cada plantilla declara en su configuración `mode: "solo" | "group" | "both"`, `minPlayers` y `maxPlayers`.

| Individuales (estudio personal) | Grupales (salas) | Ambos modos |
|---|---|---|
| Osteo Cards 3D (repetición espaciada) | Tablero (HemaPlay y variantes) | Flashcards (solo o en duelo) |
| Etiqueta el diagrama | Trivia en vivo | Caso clínico (solo o cooperativo) |
| Término del día | Escape room cooperativo | ¿Quién soy? |
| Cálculo de dosis contrarreloj | Duelo de cartas de Farmacología | Lectura de ECG |
| Repaso de errores ("lo que fallaste") | Bingo de términos (clase) | |

- **Individual**: se juega al instante, sin sala; el progreso se guarda en la cuenta (o localmente si no hay cuenta).
- **Grupal**: siempre se juega **dentro de una sala**. El modo "mismo dispositivo" (pasar el celular) se mantiene como opción gratuita y offline.

---

## 6. Cuentas y salas

### Cuentas
- **Supabase Auth**: Google + enlace mágico por correo (sin contraseñas que recordar).
- **Invitados**: quien entra por un link de sala puede jugar **sin registrarse** solo con un apodo (Supabase *anonymous sign-in*). Al terminar se le ofrece "guarda tu progreso" → convierte la cuenta invitada en cuenta real sin perder puntos. Esto reduce la fricción y convierte invitados en usuarios.
- **Perfil**: nombre, avatar/personaje, carrera, universidad, ciclo, estadísticas, logros.
- Para **crear** una sala sí se necesita cuenta (es quien paga, si aplica).

### Flujo de sala
```
Anfitrión: elige juego grupal → elige pack → configura (jugadores, tiempo, dificultad)
        → [pago, si aplica] → se crea la sala → comparte link / QR / código
Compañeros: abren el link  saludplay.app/s/K7P2QX  → apodo o login → eligen personaje
        → esperan en el lobby → el anfitrión pulsa "Empezar"
```

- **Link**: código corto no adivinable (6–8 caracteres sin letras confusas, ej. sin O/0/I/1). Botones "Copiar", "Compartir por WhatsApp" (Web Share API) y QR para mostrar en pantalla.
- **Lobby**: lista de conectados en vivo, elección de personaje, chat rápido/reacciones, el anfitrión puede expulsar y cambiar ajustes.
- **Estados de la sala**: `lobby → playing → finished → expired`. La sala caduca (ej. 24 h) para no acumular basura.
- **Reconexión**: si alguien pierde señal vuelve al mismo lugar (estado serializable + RNG con semilla).
- **Si el anfitrión se va**: el rol pasa al siguiente jugador conectado.
- **Espectadores**: entrar a mirar sin jugar (útil para clase con proyector).
- **Revancha**: "Jugar otra vez" con el mismo grupo, sin volver a compartir el link.

### Tiempo real
| Nivel | Cómo | Infraestructura |
|---|---|---|
| **A. Mismo dispositivo** (lo que hay hoy) | Turnos pasando el celular/laptop | Ninguna, funciona offline |
| **B. Sala con link** | Cada uno en su celular | Supabase Realtime: *broadcast* para acciones, *presence* para conectados |
| **C. Asíncrono** (después) | "Te reto": cada uno juega su turno cuando puede | `game_sessions` + notificaciones push |

**Decisión:** empezar con **el anfitrión como autoridad** (su dispositivo corre el motor y emite el estado; los demás solo envían acciones). Es simple y suficiente entre amigos. Cuando haya rankings públicos o premios, mover la validación a una Edge Function para evitar trampas.

### Tablas nuevas
`rooms` (código, juego, pack, anfitrión, estado, máx. jugadores, expira_en, `paid_by`, `entitlement_id`) · `room_players` (usuario o invitado, apodo, personaje, conectado, puntaje) · `entitlements` (qué pase o sala pagada tiene el usuario y hasta cuándo) · `payments` (pasarela, monto, estado, id externo) · `wallet_transactions` (si se usan créditos).
Seguridad con **RLS**: solo los miembros de una sala leen su estado; solo el anfitrión cambia ajustes; **solo el servidor** marca una sala como pagada.

---

## 7. Monetización

### Principio
**Paga uno, juegan todos.** Solo el anfitrión paga; los invitados entran gratis por el link. Así cada sala pagada trae nuevos usuarios gratis, y algunos de ellos serán los próximos anfitriones.

### Opciones de cobro (de menos a más recomendable)

| Modelo | Ejemplo | A favor | En contra |
|---|---|---|---|
| **Pago por sala** | S/ 5 por crear una sala | Muy fácil de entender | Fricción en cada partida; la comisión de la pasarela pesa mucho en montos tan pequeños |
| **Pase de grupo por tiempo** | S/ 5 = salas ilimitadas por **24 h** (noche de estudio) | Mismo precio, se siente mucho más valioso; ideal antes de un examen | Hay que controlar abuso (limitar jugadores por sala) |
| **Créditos (billetera)** | Recarga S/ 10 → 12 créditos; 1 sala = 2 créditos | **Una sola comisión por varias salas**; el bono por recarga motiva a recargar más | Un paso más de entender |
| **Suscripción** | Pro S/ 14.90/mes: salas ilimitadas + generador IA + 3D completo | Ingreso recurrente | Yape no cobra automáticamente cada mes → hay que pedir el pago cada vez o usar tarjeta |
| **Pase de ciclo / exámenes** | S/ 29.90 por 4 meses | Coincide con el calendario universitario | Ingreso concentrado en ciertas fechas |
| **Plan institucional** | Universidad o academia paga por alumno/año | Montos grandes, contrato | Venta más lenta |

**Recomendación para empezar:**
1. **Gratis siempre**: juegos individuales básicos, modo mismo dispositivo, y **1 sala online gratis por semana** (hasta 4 jugadores) para que prueben.
2. **Pase de grupo 24 h: S/ 5** (el "precio por sala" que pensabas, pero sin la sensación de pagar por cada partida).
3. **Créditos con bono** para quienes juegan seguido (S/ 10, S/ 20 con bono mayor).
4. **Pro mensual / pase de ciclo** cuando haya generador IA y 3D, porque ahí está el valor individual.
5. **Plan institucional** en la Fase 6.

### Ideas extra
- **"Vaquita"**: dividir el pase entre los del grupo (ej. S/ 1 cada uno); la sala se activa cuando se completa el monto.
- **Referidos**: invitas a 3 amigos que se registran → 1 pase gratis.
- **Packs premium verificados** por docentes (ej. "Banco ENAM/ENAE"), con parte de la venta para el docente autor.
- **Cupones** para delegados de aula o centros de estudiantes.
- **Temporada de exámenes**: promociones en semanas de parciales y finales.
- Evitar publicidad invasiva: rompe la experiencia de estudio y paga poco en este volumen.

### Yape y pagos en Perú
- **Yape manual** (captura de pantalla + revisión a mano) sirve solo para validar en las primeras semanas con pocos usuarios; no escala y se presta a fraude.
- **Automático**: usar una pasarela peruana que acepte Yape además de tarjetas (Culqi, Izipay, Niubiz o Mercado Pago tienen opciones con Yape; **comparar comisiones, monto mínimo y requisitos antes de elegir**, ya que cambian).
- **Flujo seguro**: el cliente inicia el pago → la pasarela confirma con un **webhook** a una Edge Function → el servidor registra el pago y activa el pase/créditos. Nunca activar desde el navegador.
- **Formalidad**: para cobrar con pasarela normalmente se necesita **RUC**, y hay que emitir **boleta electrónica** (la pasarela o un servicio de facturación puede automatizarla). Conviene definir esto con un contador antes de la Fase 2.
- Las comisiones tienen un componente fijo por transacción, por eso los **créditos** (menos transacciones, más grandes) son más rentables que cobrar S/ 5 cada vez.
- Mostrar precios con IGV incluido y una página de términos y política de reembolso (ej. si la sala falla por un error nuestro, se devuelve el crédito).

---

## 8. Generador desde PDF / sílabo / tema

### Flujo
1. **Subir**: PDF, texto pegado, sílabo o solo un tema ("Hematología, 3er ciclo de Tecnología Médica").
2. **Extraer temario**: la IA propone una lista de temas/subtemas con pesos → el usuario marca cuáles quiere.
3. **Generar**: N preguntas por tema, en varios tipos y dificultades, con explicación y **referencia a la página/sección del PDF**. Salida forzada al esquema JSON (structured output / tool use).
4. **Validar automático**: Zod + segunda pasada de IA que revisa: respuesta correcta única, distractores plausibles, sin ambigüedad, coherente con la fuente.
5. **Revisar (humano)**: editor tipo tabla donde el estudiante o docente aprueba, corrige o descarta. Distintivo "Verificado por docente".
6. **Configurar juego**: elegir plantilla → la lógica se arma sola (ej. en el tablero: preguntas difíciles en casillas Desafío, imágenes en Identifica).
7. **Publicar**: privado (por defecto) · compartido con enlace · clase · público.

### Cuidados importantes
- **Exactitud médica**: nunca publicar contenido IA como "verificado" sin revisión humana; botón "reportar error" en cada pregunta; aviso de que es material de estudio, no de práctica clínica.
- **Derechos de autor**: los PDFs subidos son del usuario; los packs generados son **privados por defecto** y no se muestran en el catálogo público sin aceptar términos.
- **Costos**: límite de generaciones por usuario (créditos), caché por hash del PDF, Haiku para validación, procesamiento por lotes para packs grandes.
- **Datos personales**: cumplir la ley de protección de datos de tu país; no guardar el PDF más tiempo del necesario si no hace falta.

---

## 9. Flashcards 3D (huesos y más)

- **Fuentes de modelos** (revisar licencia de cada uno): BodyParts3D (CC BY-SA), Z-Anatomy (CC BY-SA), NIH 3D, modelos con licencia CC en Sketchfab. Las licencias CC BY-SA exigen **atribución** visible y compartir derivados con la misma licencia → página de créditos.
- **Optimización**: convertir a `.glb`, comprimir con `gltf-transform` (Draco o Meshopt + texturas KTX2), objetivo **< 1–2 MB por hueso**. Versiones de bajo detalle para celulares modestos y **imagen 2D de respaldo** si no hay WebGL.
- **Hotspots**: puntos anotados sobre el modelo (accidentes óseos) guardados como datos del asset → generan preguntas `identify_3d` automáticamente.
- **Offline**: el service worker guarda los modelos de los packs descargados (cache-first).
- **Extra**: modo AR (`<model-viewer ar>`) para ver el hueso sobre la mesa desde el celular.

---

## 10. PWA como primera fase (sin tiendas)

Checklist:
- [ ] `manifest.webmanifest` (nombre, íconos 192/512 + *maskable*, `display: standalone`, colores, *screenshots*).
- [ ] Service worker: *precache* del shell; *cache-first* para modelos e imágenes; *network-first* para packs con respaldo en IndexedDB.
- [ ] Botón "Instalar app" propio (evento `beforeinstallprompt` en Android/Chrome) + instrucciones para iPhone ("Compartir → Agregar a inicio"), porque Safari no muestra ese evento.
- [ ] Modo offline real: jugar packs descargados y modo mismo dispositivo sin conexión; sincronizar progreso al volver.
- [ ] Notificaciones push (en iOS solo funcionan con la PWA instalada, iOS 16.4+).
- [ ] Pedir almacenamiento persistente (`navigator.storage.persist()`) para que el navegador no borre los packs.
- [ ] Lighthouse PWA ≥ 90 y probar en un Android de gama baja.

**Después**: empaquetar la misma PWA como **TWA** (Bubblewrap) para Google Play — requiere publicar `assetlinks.json` y suele aprobarse rápido. Para App Store, **Capacitor** (Apple exige que la app aporte algo más que una web envuelta: offline, notificaciones, AR ayudan).

---

## 11. Fases y entregables

| Fase | Duración aprox. | Entregable | Criterio de "listo" |
|---|---|---|---|
| **0. Refactor de HemaPlay** | 1–2 semanas | HemaPlay en Vite+TS, preguntas movidas a `content/packs/hematologia.json`, motor separado de la UI, PWA instalable y offline | Se juega igual que hoy, se instala en el celular y funciona sin internet |
| **1. MVP del hub** | 3–4 semanas | Inicio → elegir carrera → catálogo de packs → elegir plantilla. Plantillas: **Tablero** + **Flashcards** (2D) + **Trivia** local. 3 carreras con 2–3 packs curados cada una. Progreso local | 10 estudiantes reales lo usan una semana; medimos retención |
| **2. Cuentas y salas online** | 3–4 semanas | Login (Google / correo) + invitados con apodo, perfil, catálogo dividido en individuales/grupales, crear sala → compartir link/QR → lobby → partida, Trivia en vivo y Tablero online, revancha | Partida de 4+ celulares estable con reconexión; un invitado entra por WhatsApp en < 20 s |
| **2b. Pagos** | 2–3 semanas | 1 sala gratis/semana, Pase de grupo 24 h, créditos, pasarela con Yape + webhook, historial de pagos, boletas | Pago con Yape activa el pase sin intervención manual |
| **3. Generador desde PDF** | 4–5 semanas | Subida, temario, generación, validación, editor de revisión, compartir pack por enlace | ≥ 85 % de preguntas aceptadas sin cambios en revisión docente |
| **4. Osteo Cards 3D** | 3–4 semanas | Visor 3D, ~30 huesos principales con hotspots, repetición espaciada, modo duelo | Carga < 3 s en 4G en gama media; funciona offline |
| **5. Más plantillas** | continuo | Caso clínico, ¿Quién soy?, Etiqueta el diagrama, ECG, Duelo de Farmacología | Una plantilla nueva por mes aprox. |
| **6. Modo docente y tiendas** | 4+ semanas | Clases, asignar packs, analíticas de temas débiles, TWA en Play Store, Capacitor iOS | Primer piloto con una universidad |

> La monetización está detallada en la sección 7. Importante: **preparar el modelo de datos de pagos desde la Fase 2** (campos `paid_by`, `entitlements`), aunque se cobre después, para no rehacer las salas.

### Métricas a seguir desde la Fase 1
Retención día 1 / día 7 · partidas por usuario por semana · % de partidas en grupo · invitados por sala y % que crean cuenta · % de anfitriones que pagan después de su sala gratis · precisión por tema (para detectar preguntas mal hechas) · packs creados y compartidos.

---

## 12. Riesgos principales

| Riesgo | Mitigación |
|---|---|
| Preguntas IA con errores médicos | Revisión humana, fuente citada, botón de reporte, distintivo de verificado |
| Copyright de PDFs y modelos 3D | Packs privados por defecto, términos de uso, página de atribuciones |
| Costos de IA si crece rápido | Créditos, caché, modelos más baratos para validar, límites por cuenta gratuita |
| 3D lento en celulares baratos | Modelos comprimidos, LOD, respaldo 2D |
| Dispersarse con demasiados juegos | Toda plantilla nueva debe consumir el **mismo esquema de pack**; si no, no entra |

---

## 13. Estado actual (2026-12-07)

Hecho:
- Proyecto Vite + React + TypeScript + PWA (instalable, offline) con arquitectura por módulos (ver README.md).
- Catálogo dividido en grupal / individual, filtro por carrera.
- **HemaPlay** portado a motor puro con tests; juego local (mismo dispositivo) y **en sala online** sincronizado.
- **Microscopio 3D** (objetivos 10x/40x/100x, enfoque, iluminación) con 13 muestras: sangre, Plasmodium, sedimento urinario. Desafío de 10 muestras y atlas.
- Salas: crear → link/QR/WhatsApp → lobby → partida → revancha; invitados con apodo, traspaso de anfitrión.
- Créditos: recargas (demo), sala gratis semanal, 3 créditos por sala. Esquema Supabase con cobro atómico y acreditación idempotente.

Pendiente: Supabase Auth en la UI, billetera desde servidor, integración Culqi, Osteo Cards 3D, Trivia en vivo, Guardia, generador desde PDF.

## 14. Siguiente paso concreto (original)

**Fase 0**: crear el proyecto Vite + TS, mover las ~preguntas y datos de células de `index.html` a un pack JSON con el esquema de la sección 3, separar el motor del tablero (`PATH`, `TYPES`, turnos, `resolve`) de la UI, y agregar manifest + service worker. Conservar el `index.html` original como referencia.
