# AppGua — PWA de Gestión y Reparto

Aplicación web progresiva (PWA) offline-first para la gestión de planta y reparto de agua y soda.

## Stack base

- **React 19 + TypeScript + Vite 6**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Lucide React** para iconografía
- **vite-plugin-pwa** (Workbox) para manifest, íconos, Service Worker y caché del app shell
- **React Router DOM** con rutas protegidas por rol (`/admin` y `/reparto`)
- **Supabase JS** para autenticación y resolución de sesión/rol

## Configuración local

1. Instalar dependencias con `pnpm`:

```bash
pnpm install
```

2. Crear `.env.local` a partir de `.env.example` con las credenciales del proyecto Supabase:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
```

3. Iniciar servidor de desarrollo:

```bash
pnpm dev
```

## Build de producción y prueba PWA offline

```bash
pnpm run typecheck
pnpm run build
pnpm run preview
```

El build genera `dist/manifest.webmanifest`, `dist/sw.js` y el app shell precacheado para funcionar sin conexión.

## Roles y rutas

- `admin` (Encargado) → `/admin`
- `repartidor` (Chofer) → `/reparto`
- Sin sesión → `/login`
- Usuario autenticado sin rol válido → `/no-autorizado`

El rol se resuelve únicamente desde fuentes controladas por servidor: `app_metadata.role` (preferido) o la tabla `profiles` (`role`, `full_name`) protegida con RLS. Con conexión activa se valida la sesión con `supabase.auth.getUser()`; en modo offline se usa la sesión persistida de Supabase.

## Despliegue continuo en Netlify

El archivo `netlify.toml` configura:
- Build con `pnpm run build` publicando `dist/`.
- Redirect de SPA (`/* -> /index.html`, status `200`).
- Headers `no-cache` para `/index.html`, `/sw.js` y `/registerSW.js`, cache inmutable para `/assets/*`, y `Content-Type: application/manifest+json` para `/manifest.webmanifest`.
- Headers de seguridad HTTP (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`).

Para habilitar despliegues automáticos:
1. Subir este repositorio a GitHub (`[ADM-02]`).
2. Importar el repositorio en Netlify (`[ADM-04]`): detecta automáticamente `netlify.toml` (`pnpm run build` y directorio `dist`).
3. Cargar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en **Environment variables** del sitio en Netlify (`[ADM-03]` / `[ADM-04]`).
