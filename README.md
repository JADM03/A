# GameFeed (nombre provisional)

App móvil tipo TikTok solo de videojuegos: feed de tráilers de Steam (nuevos, en oferta y próximos), personalizado según lo que ves, con filtros, carrito propio y paso guiado a Steam. Proyecto de portfolio (desarrollo móvil). React Native + Expo, Firebase (plan gratuito), datos de Steam publicados en GitHub Pages. Coste 0.

## Documentos

- **Diseño (aprobado):** [docs/specs/2026-12-01-gamefeed-design.md](docs/specs/2026-12-01-gamefeed-design.md)
- **Plan 1 de 4 — Ingesta de Steam:** [docs/plans/2026-12-01-ingesta-steam.md](docs/plans/2026-12-01-ingesta-steam.md)
- Planes pendientes: 2 — feed, filtros y personalización · 3 — carrito, usuarios, región, idioma y "Llevar a Steam" · 4 — notificaciones y distribución.

## Estado (2026-12-01)

- [x] Diseño definido y aprobado.
- [x] Plan 1 escrito.
- [x] Ingesta de Steam implementada en la rama `ingesta` (pendiente de unir a `main`).
- [ ] Activar GitHub Pages sobre la rama `data` y lanzar el workflow por primera vez.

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
