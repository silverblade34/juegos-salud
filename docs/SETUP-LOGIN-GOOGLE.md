# Login con Google y créditos de bienvenida

SaludPlay usa **Supabase Auth** con el proveedor **Google**. Al entrar por primera vez, el servidor
crea el perfil y regala **30 créditos** (migración `0003`). Jugar requiere cuenta; cuando se acaban
los créditos, hay que recargar.

Sin las variables de Supabase la app funciona en **modo demo** (cuenta y créditos solo en el navegador).

## 1. Proyecto de Supabase

1. Crea un proyecto en <https://supabase.com/dashboard> (plan gratis). Región sugerida: São Paulo.
2. En **SQL Editor**, ejecuta en orden el contenido de:
   - `supabase/migrations/0001_init.sql`
   - `supabase/migrations/0002_daily_bonus_and_sessions.sql`
   - `supabase/migrations/0003_google_accounts_welcome.sql`
3. En **Project Settings → API** copia la **Project URL** y la **anon public key**.

## 2. Cliente OAuth en Google Cloud

Google solo permite crear este cliente desde la consola web (no desde `gcloud`).

1. Abre <https://console.cloud.google.com/auth/overview> con tu proyecto seleccionado.
2. **Branding / Pantalla de consentimiento**: tipo **Externo**, nombre `SaludPlay`, correo de soporte,
   logo opcional. Alcances: `email`, `profile`, `openid` (los básicos, no requieren verificación).
3. **Clientes → Crear cliente**: tipo **Aplicación web**.
   - **Orígenes autorizados de JavaScript**: `https://TU-DOMINIO.vercel.app` y `http://localhost:5173`
   - **URI de redireccionamiento autorizados**: `https://TU-PROYECTO.supabase.co/auth/v1/callback`
4. Copia el **ID de cliente** y el **secreto**.
5. Mientras la app esté en modo "Prueba", solo pueden entrar los correos agregados como
   *usuarios de prueba*. Para abrirla a todos: **Publicar app**.

## 3. Activar Google en Supabase

1. **Authentication → Sign In / Providers → Google**: activa, pega el ID de cliente y el secreto.
2. **Authentication → URL Configuration**:
   - **Site URL**: `https://TU-DOMINIO.vercel.app`
   - **Redirect URLs**: `https://TU-DOMINIO.vercel.app/**` y `http://localhost:5173/**`

## 4. Variables de entorno

Local (`.env.local`, no se sube al repo):

```
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

En Vercel: **Settings → Environment Variables** con los mismos dos valores, y vuelve a desplegar.

## Reglas de créditos (servidor)

| Evento | Créditos | Dónde |
|---|---|---|
| Primera vez con Google | +30 | trigger `on_auth_user_created` (`app_settings.welcome_credits`) |
| Cada día que entras | +2 | `claim_daily_bonus()` |
| Sesión individual / mismo dispositivo | −1 | `spend_credits('solo' \| 'local')` |
| Crear sala online | −3 (1 gratis por semana) | `create_room()` |
| Recarga | según paquete | Edge Function `culqi-charge` |

El cliente nunca decide su saldo: las tablas `wallets` y `wallet_transactions` solo se pueden leer
desde el navegador; los cambios pasan por funciones `security definer`.
