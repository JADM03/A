# GameFeed (nombre provisional)

App móvil tipo TikTok solo de videojuegos: feed de tráilers de Steam (nuevos, en oferta y próximos), personalizado según lo que ves, con filtros, carrito propio y paso guiado a Steam. Proyecto de portfolio (desarrollo móvil). React Native + Expo, Firebase (plan gratuito), datos de Steam publicados en GitHub Pages. Coste 0.

## Documentos

- **Diseño (aprobado):** [docs/specs/2026-12-01-gamefeed-design.md](docs/specs/2026-12-01-gamefeed-design.md)
- **Plan 1 de 5 — Ingesta de Steam:** [docs/plans/2026-12-01-ingesta-steam.md](docs/plans/2026-12-01-ingesta-steam.md)
- **Plan 2 de 5 — Feed, filtros y personalización:** [docs/plans/2026-12-10-feed-filtros-personalizacion.md](docs/plans/2026-12-10-feed-filtros-personalizacion.md)
- **Plan 3 de 5 — Carrito, usuarios, región, idioma y "Llevar a Steam":** [docs/plans/2026-12-10-carrito-usuarios-region-idioma.md](docs/plans/2026-12-10-carrito-usuarios-region-idioma.md)
- **Plan 4 de 5 — Gestos, guardados, Discover, búsqueda y "Sin conexión":** [docs/plans/2026-12-10-cambios-tras-plan-3.md](docs/plans/2026-12-10-cambios-tras-plan-3.md) (diseño: [docs/specs/2026-12-10-cambios-tras-plan-3-design.md](docs/specs/2026-12-10-cambios-tras-plan-3-design.md))
- **Ajustes tras probar el plan 4:** [docs/plans/2026-12-12-ajustes-tras-plan-4.md](docs/plans/2026-12-12-ajustes-tras-plan-4.md) (diseño: [docs/specs/2026-12-12-ajustes-tras-plan-4-design.md](docs/specs/2026-12-12-ajustes-tras-plan-4-design.md))
- **Paquete 1 — Gestos y reproducción:** [docs/plans/2026-12-12-gestos-y-reproduccion.md](docs/plans/2026-12-12-gestos-y-reproduccion.md) (diseño: [docs/specs/2026-12-12-gestos-y-reproduccion-design.md](docs/specs/2026-12-12-gestos-y-reproduccion-design.md))
- **Configuración de Firebase:** [docs/firebase-setup.md](docs/firebase-setup.md)
- Planes pendientes: paquete 2 — catálogo de 5.000 juegos y búsqueda en vivo; paquete 3 — comentarios, likes, compartir y chat; 5 — notificaciones y distribución.

## Estado (2026-12-12)

- [x] Diseño definido y aprobado.
- [x] Plan 1 — ingesta de Steam: implementada, en `main` y publicando datos cada 6 horas en GitHub Pages.
- [x] Plan 2 — feed, filtros y personalización: app Expo en `mobile/` con feed vertical de tráilers, filtros por categoría, personalización en el dispositivo y ficha ampliada.
- [x] Plan 3 — carrito, usuarios, región, idioma y "Llevar a Steam": carrito propio sincronizado con cuenta de Firebase, ajustes de región e idioma, y recorrido guiado hacia el carrito de Steam.
- [x] Plan 4 — gestos, guardados, Discover, búsqueda y "Sin conexión": toque para pausar, botón de silencio, guardados con carpetas, pestañas "Para ti" y "Descubrir", búsqueda con feed por categoría y pantalla sin conexión con reintento automático.
- [x] Ajustes tras probar el plan 4: Descubrir como feed continuo, visor horizontal de carpeta, ficha para juegos fuera del catálogo y menú de carpeta con pulsación larga.
- [x] Paquete 1 — gestos y reproducción: mantener pulsado para 2x o abrir el menú de velocidad, barra de tiempo con salto, pantalla completa y zoom con pellizco en el feed. La ficha de juego y el visor de carpeta también tienen la barra de tiempo, la pantalla completa y la velocidad de la sesión.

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

App Expo (React Native + TypeScript) con el feed de tráilers. Descarga el catálogo y los precios de la región desde GitHub Pages y personaliza el feed según lo que ves (el perfil se guarda solo en el dispositivo). La app necesita conexión: sin red muestra una pantalla "Sin conexión" y reintenta sola en cuanto vuelve la red (también hay un botón "Reintentar"). La región y el idioma se leen de la cuenta al iniciar sesión (por defecto los del dispositivo) y se cambian en Ajustes.

- **Gestos:** un toque pausa o reanuda el tráiler, un botón aparte activa o quita el sonido y el doble toque añade el juego al carrito.
- **Gestos nuevos en el feed:** mantener pulsado el 20 % izquierdo o derecho reproduce a 2x mientras se sostiene; mantener pulsado el centro abre el menú de velocidad (0,5x a 2x, para toda la sesión) con "No me interesa". Una barra de tiempo abajo permite arrastrar para saltar, y un botón abre la pantalla completa. Con dos dedos se amplía el vídeo hasta 3x: se oculta el panel, se mueve con un dedo y el feed no cambia de juego hasta volver a 1x.
- **Pestañas:** "Para ti" (feed personalizado) y "Descubrir".
- **Búsqueda:** por nombre de juego; también sugiere categorías, y al elegir una se abre un feed aparte de esa categoría sin perder el sitio en "Para ti".
- **Descubrir:** un feed continuo de juegos fuera de tus gustos, con "Me interesa" y "No me interesa" en el lateral. "No me interesa" oculta el juego y avanza al siguiente (no hay deshacer).
- **Guardados:** el botón "Guardar" del lateral guarda el juego sin comprarlo, en "Todos los guardados" o en carpetas propias (con la carpeta de sistema "Me interesa"). Se ven en la pantalla "Guardados" (🔖 en la cabecera).
- **Visor de carpeta:** al abrir un juego de una carpeta se pasa de uno a otro deslizando en horizontal, como en Fotos; en iOS se cierra deslizando hacia abajo.
- **Carpetas:** pulsación larga sobre una carpeta (en la lista de "Guardados") para "Renombrar" o "Borrar"; en "Me interesa", "Vaciar".
- **Juegos fuera del catálogo:** un juego guardado que ya no está en el catálogo se abre con su imagen y nombre, y un botón "Ver en Steam".

Para ejecutarla (requiere Node.js 22 LTS):

```powershell
cd mobile
npm install
npx expo start
```

- **Android / iOS:** escanea el código QR con la app Expo Go.
- **Web:** pulsa `w` en la terminal de Expo. De momento los tráilers solo se reproducen en Android e iOS: la reproducción en web llega en una etapa posterior, así que en web el feed muestra un aviso en lugar de los vídeos.

## Cuenta y carrito

- **Cuenta anónima:** al abrir la app se crea una cuenta anónima de Firebase, sin pedir nada. Con ella el carrito ya se guarda en la nube. Los guardados y las carpetas también se sincronizan con la cuenta, así que se recuperan en otro dispositivo al iniciar sesión con ella. Si Firebase no está configurado, la app funciona solo en el dispositivo (ver [docs/firebase-setup.md](docs/firebase-setup.md)).
- **Registro opcional:** desde Ajustes se puede crear una cuenta con correo y contraseña (o iniciar sesión en una existente). Así el carrito se recupera en otro dispositivo o tras reinstalar la app.
- **Carrito sincronizado:** se añade con doble toque, se guarda en el dispositivo y se sincroniza con la cuenta cuando hay conexión.
- **"Llevar a Steam":** es un recorrido guiado, no un solo toque. Steam no ofrece una API pública para rellenar su carrito, así que la app abre cada juego en un navegador embebido para que lo añadas tú a tu carrito de Steam y termines en él. Con una API oficial sería un solo toque.

Tests, desde `mobile/`: `npx jest` (y `npx tsc --noEmit` para comprobar los tipos).
