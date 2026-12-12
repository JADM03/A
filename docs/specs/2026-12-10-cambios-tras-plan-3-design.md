# GameFeed — Cambios tras probar el plan 3 (diseño)

> Fecha: 2026-12-10. Parte del diseño general `docs/specs/2026-12-01-gamefeed-design.md`, que sigue vigente salvo donde este documento lo cambia.
>
> **Estado: IMPLEMENTADO (2026-12-11)** (aprobado el 2026-12-10). Plan de implementación: `docs/plans/2026-12-10-cambios-tras-plan-3.md` (plan 4 de 5). Las notificaciones y la distribución pasan a ser el plan 5.

## 1. Intención y porqué

Tras probar el plan 3 en el móvil, el autor quiere que la app se comporte más como una app de vídeo comercial y que su parte de "descubrir juegos" sea más clara:

- **Gestos como en TikTok:** el toque pausa, el sonido es un botón y el doble toque sigue añadiendo al carrito.
- **Guardar sin comprar:** una lista de guardados con carpetas propias, estilo TikTok, separada del carrito, que pasa a ser solo "lo que voy a llevar a Steam".
- **Descubrir de verdad:** una pestaña "Discover" inspirada en la "Discovery Queue" de Steam, que enseña juegos **fuera** de los gustos del usuario. Refuerza el porqué del proyecto: dar visibilidad a juegos nuevos y evitar un feed que encierra (anti-objetivo de la sección 4 del diseño general).
- **Un feed más limpio:** arriba del feed solo "For you" y "Discover". Las categorías se buscan.
- **Sin uso sin conexión visible:** sin red, una pantalla clara en lugar de un feed a medias.

Sigue siendo un proyecto de portfolio: los cambios deben sentirse pulidos y quedar cubiertos por tests.

## 2. Objetivos

1. Toque simple = pausa y reanudación. Botón real de silencio. El doble toque añade al carrito.
2. Botón "Guardar" en el lateral (en lugar del de carrito), con "Todos los guardados" y carpetas propias sincronizadas con Firestore.
3. Pestañas "For you" y "Discover". Búsqueda por nombre con sugerencia de categorías, y un feed aparte por categoría.
4. Discover: cola de 12 juegos fuera de los gustos, con "Me interesa" y "No me interesa".
5. Pantalla "Sin conexión" con reintento manual y automático.
6. Pantalla "Guardados" con las carpetas y sus juegos.
7. Tres notas pendientes del plan 3: región e idioma desde Firestore al iniciar sesión, sin parpadeo negro al arrancar, e idioma que sigue al del móvil mientras no se elija a mano.

## 3. No-objetivos

- Compartir carpetas o guardados con otros usuarios.
- Sincronizar el perfil de gustos o los juegos ocultados en la nube (siguen solo en el dispositivo, sección 7.4 del diseño general).
- Reproducción en web con hls.js y la prueba de la página de pago de Steam en Android: pasan al plan 5.
- Búsqueda por texto en descripciones o etiquetas: solo por nombre del juego y nombre de categoría.

## 4. Anti-objetivos

- **Que "For you" pierda su sitio** al pasar por Discover, por un feed de categoría o por un corte de red.
- **Que Discover acabe mostrando lo mismo que "For you"**: su razón de ser es enseñar lo que el usuario no suele ver.
- **Perder guardados**: un juego guardado sin red o en otro dispositivo no puede desaparecer, y uno quitado no puede "resucitar".
- **Gastar el plan gratuito de Firestore**: nada del feed, de Discover ni de la búsqueda lee de Firestore.
- Que un toque para pausar se confunda con un doble toque o al revés.

## 5. Restricciones

- Las del diseño general: Expo SDK 58 (expo-router, TypeScript strict, Jest), Firebase Spark con el SDK de JavaScript, coste 0, desarrollo en Windows y pruebas con Expo Go.
- Dependencias nuevas, solo con `npx expo install`: `@react-native-community/netinfo` (incluida en Expo Go) y `expo-splash-screen`.
- Las reglas de Firestore viven en `firebase/firestore.rules` y el autor las pega a mano en la consola (ver `docs/firebase-setup.md`). Hay que avisarle cuando cambien.

## 6. Enfoques considerados

### 6.1 Guardados y carpetas en Firestore (decidido por el autor: opción 1)

| Opción | Resumen | Valoración |
|---|---|---|
| **1. Un documento por juego guardado y otro por carpeta** ✅ | `users/{uid}/saved/{appid}` con la lista de carpetas del juego; `users/{uid}/folders/{id}` con el nombre. | Mismo patrón que el carrito (marcas de borrado y "gana el cambio más reciente" por documento), así que reutiliza su lógica de fusión ya probada. Cambios en dos dispositivos sobre juegos distintos no chocan. Si se cambian a la vez las carpetas **del mismo juego**, gana el último entero (aceptado). |
| 2. Un único documento con todo | Todo en `users/{uid}/meta/saved`. | Cualquier cambio en dos dispositivos pisa todo lo demás, y hay un límite de 1 MB. Descartada. |
| 3. Un documento por carpeta con su lista de juegos | `folders/{id}.appids[]`. | "Todos" sería una unión de carpetas, y quitar un juego de todo obliga a escribir en muchos documentos. Descartada. |

### 6.2 Cómo funciona "Guardar" (decidido por el autor: modelo TikTok con "Todos")

- **A (elegida, con el matiz del autor):** un toque guarda al instante en "Todos los guardados" y aparece un aviso con "Elegir carpeta". Las carpetas son subconjuntos de "Todos".
- B (descartada): un toque abre la hoja de carpetas. Es un paso más en cada guardado.

### 6.3 Categorías (decidido por el autor)

- Elegir una categoría abre **un feed aparte** y deja "For you" intacto. Lo que se ve en él sí ajusta los pesos del perfil, así que "For you" empieza a mostrar cosas parecidas.
- Descartado: filtrar "For you" en el sitio, como hacían los chips.

### 6.4 Decisiones de construcción (del constructor, anunciadas al autor)

- "For you" y "Discover" viven en la misma pantalla, montadas las dos; solo reproduce la activa.
- El feed de categoría es una ruta de pila propia que reutiliza el mismo componente de feed.
- "Sin conexión" es una capa en el layout raíz, por encima de todas las pantallas.
- La sincronización del carrito se generaliza para que carrito y guardados compartan motor.

## 7. Diseño

### 7.1 Gestos y botones del vídeo

- **Toque simple:** pausa o reanuda el tráiler activo. En pausa se muestra un icono ▶ grande y semitransparente en el centro, que no bloquea toques. La pausa es del vídeo activo: al pasar a otro tráiler, el nuevo empieza reproduciéndose y la pausa se olvida. El tiempo en pausa no cuenta como tiempo viendo (el medidor de visualización ya se pausa con la reproducción; se reutiliza).
- **Doble toque:** añade al carrito con la animación actual. No pausa ni reanuda: el detector de toques ya distingue simple de doble y solo cambia la acción del toque simple.
- **Botón de silencio:** el icono de volumen del lateral pasa a ser un botón real (`accessibilityRole="button"`). El silencio es global para todos los feeds y empieza activado, como hoy.
- **Lateral, de arriba abajo:** Guardar, Silencio, Ficha (ⓘ). El botón de carrito del lateral desaparece.
- Las pausas de sistema (app en segundo plano, otra pantalla encima, pantalla "Sin conexión") siguen funcionando aparte. Al volver, se respeta la pausa del usuario si la había.

### 7.2 Guardados

**Modelo (local-first, igual que el carrito):**

```ts
interface SavedGame {
  appid: number; name: string; headerImage: string;
  savedAt: number;            // cuándo se guardó en "Todos"
  folders: string[];          // ids de carpetas; sin duplicados
  updatedAt: number; deleted: boolean;
}
interface Folder {
  id: string;                 // 'interested' para "Me interesa"; el resto, aleatorio
  name: string;               // '' en la carpeta de sistema: su nombre sale de los textos traducidos
  system: boolean;
  createdAt: number; updatedAt: number; deleted: boolean;
}
interface SavedState { games: Record<string, SavedGame>; folders: Record<string, Folder> }
```

- **Guardar** (un toque en el botón, juego no guardado): crea o revive el `SavedGame` con `folders: []`. Aparece un aviso unos 4 s: «Guardado · Elegir carpeta».
- **Volver a tocar "Guardar"** (juego guardado): lo marca como borrado (quitado de "Todos" y de todas sus carpetas). El aviso dice «Quitado de guardados · Deshacer». "Deshacer" lo restaura con las carpetas que tenía.
- **Elegir carpeta:** hoja inferior con las carpetas (casillas, varias a la vez) y «+ Nueva carpeta» (nombre de 1 a 40 caracteres, sin espacios al principio o al final; si ya existe una carpeta con ese nombre sin distinguir mayúsculas, se marca la existente). La carpeta nueva queda marcada al crearse. Los cambios se aplican al cerrar la hoja.
- **Carpeta "Me interesa"** (`id: 'interested'`, `system: true`): la crea la app la primera vez que hace falta. No se puede renombrar ni borrar, solo vaciar.
- **Borrar una carpeta** marca la carpeta como borrada. Los juegos que la tenían **no se reescriben** (para no gastar escrituras): al mostrar, se ignoran los ids de carpetas borradas o inexistentes. Cuando un juego se vuelva a escribir por otro motivo, se limpia su lista.
- **Vaciar "Me interesa"** quita `'interested'` de cada juego que la tenía (una escritura por juego). Los juegos siguen en "Todos".
- **Fusión:** por documento, gana el `updatedAt` mayor y un empate conserva lo local. Es la misma regla y la misma lógica que el carrito, generalizada.
- **Firestore:** `users/{uid}/saved/{appid}` y `users/{uid}/folders/{id}`. Las reglas solo permiten al dueño, y exactamente esos campos con sus tipos (como en el carrito). Además: `name` de hasta 40 caracteres, `folders` como lista de hasta 50 elementos y `appid` igual al id del documento.
- **Cuenta:** mismo comportamiento que el carrito. Al pasar de anónimo a registrado se fusiona; al cerrar sesión de una cuenta registrada se vacían los guardados del dispositivo.
- **Señal de perfil:** guardar cuenta como señal positiva fuerte, con la misma intensidad que añadir al carrito.

### 7.3 Pantalla "Guardados" (`/saved` y `/saved/[folder]`)

- Se abre con un icono de marcador arriba, junto al carrito y los ajustes.
- **Lista:** "Todos los guardados (n)" primero, "Me interesa (n)" segundo (solo si existe) y después las carpetas del usuario por fecha de creación. Al final, «+ Nueva carpeta».
- **Carpeta:** cuadrícula de 2 columnas con portada, nombre y precio actual en la región (con la misma `PriceLine` del feed). Si un juego ya no está en el catálogo, se muestra con su nombre e imagen guardados, sin precio. Se ordena del más reciente al más antiguo.
- **Tocar un juego** abre su ficha. **Pulsación larga** abre un menú con «Quitar de esta carpeta» (en "Todos", «Quitar de guardados») y «Carpetas…», que abre la misma hoja de 7.2.
- **Menú de la carpeta** (⋯ arriba): «Renombrar» y «Borrar carpeta» (con confirmación) en las carpetas del usuario; «Vaciar» (con confirmación) en "Me interesa"; nada en "Todos".
- **Vacío:** "Todos" sin juegos muestra «Toca 🔖 en un tráiler para guardarlo»; una carpeta vacía muestra «Esta carpeta está vacía».

### 7.4 Ficha del juego

- Sigue con «Añadir al carrito». Debajo se añade «Guardar» / «Guardado», que funciona igual que el botón del lateral, aviso incluido.

### 7.5 Parte de arriba del feed y búsqueda

```
┌─────────────────────────────────────┐
│ [🔍 Buscar juegos…]   🔖  🛒3  ⚙️     │
│        For you   ·   Discover       │
```

- **Pestañas:** "For you" / "Discover" en inglés y "Para ti" / "Descubrir" en español. La activa se resalta. Al cambiar de pestaña, el feed que se deja se pausa sin perder su posición.
- **Barra de búsqueda:** al tocarla se abre `/search` con el teclado ya abierto.
  - **Texto vacío:** menú de categorías. Primero Nuevos, Ofertas y Próximos; después los géneros, con la misma lista que daban los chips (`buildChips`, sin "Para ti").
  - **Con texto:** se compara sin distinguir mayúsculas ni acentos. Primero las categorías cuyo nombre (traducido para Nuevos, Ofertas y Próximos; el original para los géneros) contiene el texto. Después hasta 30 juegos aptos para la región y la plataforma cuyo nombre contiene el texto: primero los que empiezan por él y luego por orden alfabético. Cada juego se muestra con miniatura, nombre y precio.
  - **Sin resultados:** «No hay resultados para "…"».
- **Tocar una categoría** abre `/category/[key]` (por ejemplo `sale`, `new`, `upcoming`, `genre:Action`). **Tocar un juego** abre su ficha.
- La búsqueda trabaja con el catálogo ya descargado; no hace peticiones de red.

### 7.6 Feed de categoría (`/category/[key]`)

- Mismo feed vertical, con «←» y el nombre de la categoría arriba. Usa el ranking actual con ese filtro (lo que hacían los chips) y el mismo registro de señales y de vistos. Así lo que se ve aquí ajusta el perfil y "For you" lo refleja en sus siguientes tandas.
- Al abrir un género se registra la señal ligera de "filtro" en ese género, como hoy. Las categorías que no son géneros no registran señal por abrirse.
- "For you" no se toca: sigue montado debajo, pausado, con su lista y su posición.
- Clave desconocida o sin juegos: mensaje vacío con «←».

### 7.7 Discover
> Sustituido por docs/specs/2026-12-12-ajustes-tras-plan-4-design.md (sección 5.4): Discover es ahora un feed continuo y «No me interesa» ya no tiene «Deshacer».
> Nota: el deshacer de «No me interesa» descrito aquí fue sustituido por docs/specs/2026-12-12-ajustes-tras-plan-4-design.md (sección 5.4).

- **Cola:** 12 juegos. Los candidatos son los aptos para la región y la plataforma, ni vistos (`profile.seen`) ni ocultados (`profile.hidden`), ni ya en la cola actual. Se ordenan por puntuación de gustos ascendente (`scoreGame`) y se toman los de puntuación ≤ 0. Si no llegan a 12, se completa con los siguientes de menor puntuación. Para no dar siempre el mismo orden, los empates se barajan. Si no queda ningún candidato, se muestra «No quedan juegos por descubrir ahora mismo».
- **Formato:** un tráiler vertical a pantalla completa, de uno en uno. Toque = pausa, doble toque = carrito y botón "Guardar" en el lateral, igual que en el feed. Arriba, «3 / 12».
- **Deslizar hacia arriba = «No me interesa»** (decidido por el autor, para no cortar el ritmo de scroll). Tiene exactamente el mismo efecto que el botón. No se puede volver atrás deslizando hacia abajo: la cola solo avanza. Como un deslizamiento accidental ocultaría el juego para siempre, tras cada «No me interesa» (con botón o deslizando) aparece unos 4 s el aviso «Oculto · Deshacer». "Deshacer" vuelve a ese juego, lo saca de `profile.hidden` y revierte la señal (aplica la inversa).
- **Botones grandes abajo:** «No me interesa» y «Me interesa», y un enlace pequeño «Saltar».
  - **No me interesa:** señal `notInterested` (más negativa que un salto; valor inicial −2), el juego pasa a `profile.hidden` (no vuelve a salir en ningún feed ni cola) y avanza.
  - **Me interesa:** señal `interested` (igual que el carrito, +3); guarda el juego en "Todos" y en "Me interesa" (aviso «Guardado en Me interesa») y avanza.
  - **Saltar:** avanza sin señal y sin ocultarlo. El juego queda como visto.
  - La señal automática de la visualización (completo, salto…) **no** se aplica en Discover: aquí manda la respuesta explícita.
  - Los tres botones marcan el juego como visto, así que no vuelve a aparecer en una cola futura ni sale como nuevo en "For you".
  - El silencio es el mismo que en el resto de feeds.
- **Progreso:** la cola y la posición se guardan en el dispositivo (`discover:v1`). Al salir y volver, o al reabrir la app, se sigue donde se estaba. Si entretanto un juego de la cola deja de estar disponible en la región, se salta.
- **Fin:** «Cola terminada» con un resumen («Te interesan 3») y el botón «Otra cola», que genera una nueva.
- **Ocultos en "For you":** el ranking de "For you" y de las categorías excluye `profile.hidden`. La búsqueda **sí** los muestra, porque el usuario los busca a propósito.

### 7.8 Perfil

- Se añaden `hidden: number[]` al perfil (con un límite de 2.000 elementos; al superarlo se descartan los más antiguos) y las señales `interested` y `notInterested` a `FEED_CONFIG.deltas`.
- Migración: un perfil guardado sin `hidden` se carga con `hidden: []` y no se pierde.

### 7.9 Sin conexión

- **Detección:** `@react-native-community/netinfo`. Se considera sin red si `isConnected === false` o si `isInternetReachable === false`. Un `null` (aún desconocido) cuenta como con red.
- **Espera:** la pantalla solo aparece si la falta de red dura más de 1,5 s. Al volver la red desaparece al momento.
- **Capa global:** en el layout raíz, por encima del `Stack`, a pantalla completa: icono, «Sin conexión», «Revisa tu conexión. Lo reintentamos en cuanto vuelva.» y «Reintentar». Mientras se ve, la reproducción se pausa (como al ir a segundo plano) y nada se desmonta debajo.
- **Al abrir sin red:** se muestra la capa en lugar del feed, aunque haya catálogo en caché. La caché sigue cargándose por debajo, así que al volver la red el feed aparece al instante y después se refresca.
- **Al volver la red:** si el catálogo estaba en error, se reintenta solo. Se lanzan las sincronizaciones del carrito y de los guardados.
- **«Reintentar»:** vuelve a consultar el estado de la red (`NetInfo.refresh()`) y, si hay red, quita la capa y reintenta lo que estuviera en error.
- **Por dentro, sin cambios:** caché del catálogo, carrito y guardados locales y sincronización posterior. El README deja de anunciar el uso sin conexión.

### 7.10 Notas pendientes del plan 3

- **Región e idioma desde Firestore al iniciar sesión:**
  - `users/{uid}` guarda además `regionChosen` y `languageChosen`.
  - Al tener sesión, la app **lee** `users/{uid}` antes de escribir nada.
  - Por cada ajuste: si en la nube está elegido a mano y en el dispositivo no, se adopta el de la nube. Si en el dispositivo está elegido a mano, gana el dispositivo y se escribe. Si ninguno está elegido a mano, se escribe el detectado solo si la nube no tiene valor.
  - La lectura fallida (sin red) no bloquea nada y se reintenta en la siguiente sesión lista.
  - Las reglas aceptan los dos campos nuevos (booleanos).
- **Idioma que sigue al del móvil:** el ajuste guarda `languageChosen`, igual que `regionChosen`. Mientras no se elija a mano, el idioma se vuelve a detectar en cada arranque. Ajustes guardados sin ese campo se tratan como `languageChosen: false`, sin perderse.
- **Sin parpadeo negro:** la pantalla de inicio de Expo (`expo-splash-screen`) se mantiene hasta que los ajustes estén cargados y el catálogo haya respondido: con datos, con error o con la capa "Sin conexión". Hay un tope de 5 s para no quedarse colgada.

### 7.11 Textos

- Todos los textos nuevos, en inglés y español, salen del diccionario tipado actual (`src/i18n/strings.ts`). También se actualizan los que hablaban del botón del carrito (por ejemplo `cartEmptyHint`).

## 8. Tests (a detallar en el plan)

Cada tarea del plan lleva sus tests y una revisión al terminarla. Casos clave:

1. Toque simple pausa y reanuda; el doble toque añade al carrito sin pausar; el botón de silencio silencia; la pausa se olvida al cambiar de tráiler.
2. Guardar, quitar y deshacer; varias carpetas por juego; borrar una carpeta no toca los juegos; "Me interesa" no se puede borrar; fusión local/nube sin "resurrecciones".
3. Búsqueda sin acentos ni mayúsculas, con categorías primero; el feed de categoría no cambia la lista ni la posición de "For you"; sus señales cambian el perfil.
4. Cola de Discover: solo baja puntuación, sin vistos ni ocultos, 12 o menos; "No me interesa" (botón o deslizar hacia arriba) oculta también en "For you" y "Deshacer" lo revierte del todo; "Me interesa" guarda en la carpeta; se retoma tras reabrir.
5. Sin conexión: espera de 1,5 s, capa por encima sin desmontar, reintento automático y manual.
6. Ajustes: la nube gana a lo detectado y lo elegido a mano gana a la nube; el idioma sigue al móvil hasta elegirlo; un perfil y unos ajustes antiguos se migran sin perder nada.

## 9. Lo que queda al constructor

- Componentes concretos (hoja inferior, aviso, cuadrícula), animaciones y estilos, dentro del estilo oscuro actual.
- Cómo generalizar el motor de sincronización (tipos genéricos o fábrica), manteniendo los tests del carrito.
- Orden exacto de las tareas del plan y su reparto.
- Valores finos (duración del aviso, delta de `notInterested`, límite de `hidden`), como parámetros ajustables.

## 10. Decisiones del constructor que el autor debe revisar

- Discover avanza con los botones o deslizando hacia arriba (= «No me interesa», decidido por el autor). No hay vuelta atrás deslizando, y hay un aviso con «Deshacer» tras cada «No me interesa». Hay también un «Saltar» pequeño.
- "Saltar" en Discover no oculta ni penaliza.
- En Discover no se aplican las señales automáticas de visualización.
- La búsqueda sí muestra los juegos ocultados por "No me interesa".
- Borrar una carpeta no reescribe los juegos (ahorro de escrituras).
- Guardar a mano cuenta como señal positiva fuerte (igual que el carrito). Quitarlo de guardados no resta.
- Pestañas traducidas: "Para ti" / "Descubrir" en español.
- Espera de 1,5 s antes de "Sin conexión" y tope de 5 s de la pantalla de inicio.
