# GameFeed (nombre provisional)

App móvil tipo TikTok solo de videojuegos: feed de tráilers de Steam (nuevos, en oferta y próximos), personalizado según lo que ves, con filtros, carrito propio y paso guiado a Steam. Proyecto de portfolio (desarrollo móvil). React Native + Expo, Firebase (plan gratuito), datos de Steam publicados en GitHub Pages. Coste 0.

## Documentos

- **Diseño (aprobado):** [docs/specs/2026-12-01-gamefeed-design.md](docs/specs/2026-12-01-gamefeed-design.md)
- **Plan 1 de 4 — Ingesta de Steam:** [docs/plans/2026-12-01-ingesta-steam.md](docs/plans/2026-12-01-ingesta-steam.md)
- **Plan 2 de 4 — Feed, filtros y personalización:** [docs/plans/2026-12-10-feed-filtros-personalizacion.md](docs/plans/2026-12-10-feed-filtros-personalizacion.md)
- **Plan 3 de 4 — Carrito, usuarios, región, idioma y "Llevar a Steam":** [docs/plans/2026-12-10-carrito-usuarios-region-idioma.md](docs/plans/2026-12-10-carrito-usuarios-region-idioma.md)
- Planes pendientes: 4 — notificaciones y distribución.

## Estado (2026-12-10)

- [x] Diseño definido y aprobado.
- [x] Plan 1 — ingesta de Steam: implementada, en `main` y publicando datos cada 6 horas en GitHub Pages.
- [x] Plan 2 — feed, filtros y personalización: app Expo en `mobile/` con feed vertical de tráilers, filtros por categoría, personalización en el dispositivo y ficha ampliada.

## Puesta en marcha

Requiere Node.js 22 LTS. La fase de detalles de la ingesta se corta a los 75 minutos (o tras 10 fallos seguidos); lo pendiente se pide en la siguiente ejecución.

```powershell
winget install --id Git.Git -e --source winget
winget install --id OpenJS.NodeJS.LTS -e --source winget
git clone https://github.com/JADM03/A.git
```

## Datos de Steam

Un workflow de GitHub Actions (`.github/workflows/ingest.yml`) ejecuta la ingesta cada 6 horas (y a mano con "Run workflow"). Lee el catálogo y los precios por región de Steam y publica el resultado como JSON estático en la rama `data`, servida con GitHub Pages:

- Catálogo: `https://jadm03.github.io/A/public/catalog.json`
- Precios por región: `https://jadm03.github.io/A/public/prices/<cc>.json` (por ejemplo `es.json`)

Para ejecutar la ingesta en local, desde `ingest/`: `npx tsx src/main.ts --data <directorio> [--limit N]`.

## App (`mobile/`)

App Expo (React Native + TypeScript) con el feed de tráilers. Descarga el catálogo y los precios de la región del dispositivo desde GitHub Pages, los guarda para usarlos sin conexión y personaliza el feed según lo que ves (el perfil se guarda solo en el dispositivo).

Para ejecutarla (requiere Node.js 22 LTS):

```powershell
cd mobile
npm install
npx expo start
```

- **Android / iOS:** escanea el código QR con la app Expo Go.
- **Web:** pulsa `w` en la terminal de Expo. De momento los tráilers solo se reproducen en Android e iOS: la reproducción en web llega en una etapa posterior, así que en web el feed muestra un aviso en lugar de los vídeos.

Tests, desde `mobile/`: `npx jest` (y `npx tsc --noEmit` para comprobar los tipos).
