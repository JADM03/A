# GameFeed — Ajustes tras probar el plan 4 (diseño corto)

**Estado:** IMPLEMENTADO (2026-12-12)
**Rama:** `app-tweaks`, sale de `app-changes`
**Parte de:** el plan 4 ([diseño](2026-12-10-cambios-tras-plan-3-design.md)). Este documento sustituye la sección 7.7 (Discover) de ese diseño y amplía las secciones 7.3 y 7.4.

## 1. Intención

Al probar el plan 4 en un iPhone, el autor encontró cinco cosas que mejorar:

1. **Juegos que ya no están en el catálogo.** Si un juego guardado sale del catálogo, su ficha muestra "Juego no encontrado". El catálogo se regenera cada 6 h con un número limitado de juegos, así que pasa sobre todo con los próximos lanzamientos.
2. **Borrar carpetas.** Se puede, pero la opción está escondida en el "⋯" de dentro de la carpeta.
3. **Ver los juegos de una carpeta.** Hay que entrar y salir de cada uno.
4. **Discover no tiene animación** al pasar de un juego a otro.
5. **Discover es demasiado parecido a la cola de Steam.** La idea es otra: ver juegos que no encajan en los gustos del usuario, sin tener que copiar la cola de Steam.

## 2. Objetivos

- Abrir un juego de una carpeta da una vista a pantalla completa en la que se pasa de juego en juego **en horizontal, como en Fotos**.
- Un juego guardado se puede ver siempre, aunque haya salido del catálogo.
- Borrar y renombrar carpetas se encuentra sin buscarlo.
- Discover es un **feed continuo**, que se mueve igual que "Para ti" (con la misma animación) y muestra juegos fuera de los gustos del usuario.

**No-objetivos:** sincronizar el perfil de gustos; tráiler para juegos que ya no están en el catálogo (sus datos de vídeo vienen del catálogo); cambiar "Para ti", la búsqueda o el carrito.

**Anti-objetivos:**
- Que Discover y "Para ti" se manejen de forma distinta.
- Perder la posición del usuario al volver a una pestaña o a una carpeta.
- Que un juego aparezca como "no encontrado" en una carpeta.

## 3. Restricciones

Son las mismas del plan 4: coste 0, Expo Go, TypeScript strict, Jest, todos los textos en `src/i18n/strings.ts`, y Firestore sin cambios de reglas. **No hay dependencias nuevas.**

## 4. Enfoques (decididos por el autor)

**A. Paso horizontal entre los juegos de una carpeta.** Opciones consideradas:
- **A1 — elegida.** La lista horizontal de React Native, página a página (`FlatList` con `horizontal` y `pagingEnabled`). Funciona en Expo Go, iOS, Android y web, sin dependencias.
- **A2 — descartada.** `react-native-pager-view`. Es una dependencia nativa y no funciona en web.

**B. Discover como feed continuo.** Opciones consideradas:
- **B1 — elegida.** Reutilizar el mismo feed vertical de "Para ti" (`FeedView`/`FeedList`) con otra fuente de juegos.
- **B2 — descartada.** Mantener la pantalla actual y añadirle animaciones a mano: más código y dos maneras distintas de moverse por los vídeos.

## 5. Diseño

### 5.1 Visor de carpeta (horizontal) — `/saved/[folder]/[appid]` o equivalente

- **Al abrirse.** Tocar un juego en la cuadrícula de una carpeta (o en "Todos") abre el visor en ese juego.
- **Paso entre juegos.** Deslizar a izquierda o derecha pasa al juego anterior o siguiente, en el mismo orden de la cuadrícula. Arriba se ve el nombre, la posición ("2 / 5") y "⋯".
- **Cerrar.** La flecha "‹" vuelve a la cuadrícula. En iOS, deslizar hacia abajo cierra el visor: es una pantalla normal de la pila que sube desde abajo (no una hoja modal), para que el aviso y la pantalla de sin conexión sigan visibles. La cuadrícula conserva su posición.
- **Contenido de cada página.** Cada página es la **ficha del juego** (5.2).
- **Reproducción.** Solo reproduce la página visible. Un toque pausa o reanuda el tráiler. El sonido usa el mismo silencio global (`useMute`).
- **"⋯".** Ofrece las mismas acciones que la pulsación larga en la cuadrícula: quitar de la carpeta (o de guardados, si es "Todos") y elegir carpetas.
  - Si el juego que se ve deja de pertenecer a la carpeta, el visor pasa al siguiente (o al anterior, si era el último).
  - Si la carpeta se queda vacía o se borra, el visor se cierra.
- **Lista de juegos.** Es la misma que muestra la cuadrícula, en vivo. Los cambios de sincronización se reflejan sin perder el juego que se está viendo (se mantiene por `appid`).

### 5.2 Ficha del juego (nueva forma)

- **Arriba, el tráiler** en lugar de la imagen. Se reproduce cuando la ficha está visible y enfocada, y el toque pausa. Si el tráiler no está disponible en la plataforma, se muestra la imagen como hasta ahora.
- **Debajo,** como ahora: nombre, precio, "Añadir al carrito" y "Guardar"/"Guardado".
- **La ruta `/game/[appid]`** (desde el feed, la búsqueda o el carrito) usa la misma ficha, sin paso horizontal.
- **Juego que ya no está en el catálogo,** si está guardado: se muestran su imagen y su nombre guardados, una nota "Ya no está en el catálogo de GameFeed" y un botón **"Ver en Steam"**, que abre la página del juego en Steam (`https://store.steampowered.com/app/{appid}`) con el navegador del sistema o la app de Steam (decisión del constructor: el navegador integrado de la app está pensado para llevar el carrito y no para una página suelta). No hay precio ni botón de carrito, y "Guardado" sigue funcionando.
- **Juego que no está en el catálogo ni en guardados:** sigue mostrando "Juego no encontrado".

### 5.3 Carpetas

- **En "Guardados",** mantener pulsada una carpeta propia abre "Renombrar / Borrar". Para "Me interesa", la opción es "Vaciar". "Todos" no tiene menú.
- **El "⋯" de dentro de la carpeta** se queda tal como está.

### 5.4 Discover como feed continuo

- **Mismo componente que "Para ti".** Discover usa `FeedView`/`FeedList`: tráileres verticales, deslizar hacia arriba para el siguiente y hacia abajo para el anterior, la misma animación, el mismo toque para pausar, el silencio, el doble toque para el carrito y "Guardar".
  - El autor escribió la dirección al revés. Se le preguntó y aprobó que sea igual que "Para ti".
- **Fuente de juegos.** Lotes continuos (más al acercarse al final, como "Para ti") de juegos elegibles en la región, no ocultos y no vistos, con puntuación de perfil ≤ 0. Se ordenan por **|puntuación| ascendente**: primero los géneros sin explorar (peso 0) y después los poco gustados; los más rechazados, al final. Hay mezcla aleatoria entre empates.
  - Si no quedan juegos no vistos, se reciclan los ya vistos con puntuación ≤ 0, como hace "Para ti" con sus capas.
  - Si aun así no hay ninguno, se muestra el estado vacío con el texto actual de Discover.
- **Botones en el lateral,** junto a "Guardar" (sustituyen a los botones grandes de abajo):
  - **"Me interesa"** registra la señal `interested` (+3), guarda el juego en la carpeta "Me interesa" y lo marca visualmente. Si se pulsa de nuevo no hace nada más.
  - **"No me interesa"** registra `notInterested` (−2), oculta el juego para siempre (también en "Para ti") y **pasa al siguiente con la animación de deslizamiento**. No hay "Deshacer".
- **Lo que se quita:** la cola de 12 juegos, su progreso, su memoria guardada (`discover:v1`), "Saltar", "Deshacer", "Cola terminada" y "Otra cola", el deslizamiento hacia arriba como "No me interesa" y el desplazamiento del aviso que existía para los botones de abajo.
  - Si queda guardada una cola antigua en el dispositivo, se ignora y se borra.
- **Señales automáticas.** Discover registra las mismas señales que "Para ti": vídeo completo, repetición y salto. Así, un juego de Discover que ves entero empieza a influir en "Para ti", que es la intención.
  - El orden por |puntuación| evita que los saltos hagan que Discover insista en los géneros rechazados.
- **Las dos pestañas siguen montadas.** Cambiar de pestaña no pierde la posición en ninguna, y solo suena la activa.

### 5.5 Textos nuevos (en/es)

- "Ya no está en el catálogo de GameFeed" / "No longer in GameFeed's catalog"
- "Ver en Steam" / "View on Steam"
- La posición "2 / 5"
- Los textos de "Me interesa" y "No me interesa" se reutilizan.
- Se eliminan los textos de la cola que ya no se usen.

## 6. Tests clave

- **Visor:**
  - Abre en el juego tocado y desliza al siguiente y al anterior.
  - Solo reproduce la página visible.
  - Quitar el juego visto pasa al siguiente. La carpeta vacía o borrada cierra el visor.
  - Un juego fuera del catálogo muestra la imagen guardada y "Ver en Steam".
- **Ficha:**
  - El tráiler aparece arriba y el toque pausa.
  - Un juego guardado fuera del catálogo no muestra "no encontrado".
  - Un juego desconocido sí muestra "no encontrado".
- **Carpetas:** la pulsación larga en "Guardados" ofrece "Renombrar / Borrar" en las propias y "Vaciar" en "Me interesa".
- **Discover:**
  - El orden por |puntuación| deja los rechazados al final, y no aparecen ocultos ni juegos con puntuación > 0.
  - Se reciclan los vistos cuando se acaban los nuevos.
  - "No me interesa" oculta, baja pesos y avanza con animación.
  - "Me interesa" guarda en "Me interesa" y sube pesos.
  - No hay "Deshacer".
  - Cambiar de pestaña conserva la posición.
  - La memoria `discover:v1` antigua se borra.
- **Todos los tests actuales** que no prueban comportamiento retirado siguen en verde.

## 7. Lo que queda al constructor

- La ruta exacta del visor y cómo se pasa la lista de la carpeta.
- Cómo `useFeed` recibe la fuente de Discover: un tipo de filtro nuevo o una función de lote.
- El diseño visual de los botones laterales y de la tarjeta de "Ya no está en el catálogo".
- La URL de la tienda de Steam para "Ver en Steam" (`https://store.steampowered.com/app/{appid}`).

## 8. Decisiones del constructor (para revisar)

1. Cada página del visor es la ficha con el tráiler arriba, no el tráiler a pantalla completa. El autor lo aceptó para probarlo.
2. El visor es una pantalla normal que sube desde abajo y se cierra deslizando hacia abajo (no una hoja modal: un modal nativo tapa el aviso y la pantalla de sin conexión).
3. Discover se ordena por |puntuación| ascendente. Antes se ordenaba por puntuación ascendente, lo que ponía primero los géneros rechazados.
4. Discover registra señales automáticas, igual que "Para ti".
5. "Me interesa" no avanza solo; "No me interesa" sí.
6. "Ver en Steam" abre el navegador del sistema (o la app de Steam), no el navegador integrado del carrito.
7. En Discover, el juego ocultado con "No me interesa" se queda atrás en la lista: si vuelves deslizando hacia abajo lo ves, pero no vuelve a aparecer en lotes nuevos ni en "Para ti".
