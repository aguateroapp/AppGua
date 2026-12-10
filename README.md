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

El rol se resuelve desde `app_metadata.role`, `user_metadata.role` o la tabla `profiles` (`role`, `full_name`), con respaldo en caché local para reapertura offline de la PWA.

## Despliegue continuo en Vercel

El archivo `vercel.json` configura:
- Rewrites de SPA (`/(.*) -> /index.html`).
- Headers `no-cache` para `/sw.js` y `/registerSW.js`, y `Content-Type: application/manifest+json` para `/manifest.webmanifest`.

Para habilitar despliegues automáticos:
1. Subir este repositorio a GitHub (`[ADM-02]`).
2. Vincular el repositorio en Vercel (`[ADM-04]`) con framework preset **Vite** (`pnpm install` / `pnpm run build`, output `dist`).
3. Cargar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en Environment Variables del proyecto en Vercel (`[ADM-03]` / `[ADM-04]`).
