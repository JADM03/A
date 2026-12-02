# GameFeed — Documento de diseño

> Nombre provisional. Fecha: 2026-12-01.
>
> **Estado: APROBADO (2026-12-01).** Siguiente paso: plan de implementación.

## 1. Intención y porqué

Una app móvil con feed vertical de video al estilo TikTok, dedicada **exclusivamente a videojuegos**: tráilers de juegos recién lanzados, en oferta y próximos lanzamientos de Steam. El usuario descubre juegos deslizando, y los que le interesan los añade a un carrito dentro de la app para luego llevarlos a Steam.

**Por qué existe:**
- **Para el jugador:** descubrir juegos nuevos de forma pasiva y entretenida, aprovechando el hábito del feed. El foco es dar **visibilidad a juegos nuevos**, no solo a los grandes éxitos.
- **Para el autor:** proyecto de **portfolio orientado a desarrollador móvil**. Debe demostrar dominio del desarrollo móvil (feed de video fluido, gestos, animaciones, offline, notificaciones, arquitectura y rendimiento medido).
- **A futuro:** poder presentarlo a Valve/Steam como propuesta de funcionalidad. La integración con Steam se diseña para ser respetuosa y conectable a un servicio oficial si algún día existe.

**Cómo se ve el éxito:** un reclutador abre un enlace (web) o instala el APK, y el feed se siente tan fluido como una app comercial; el README muestra métricas de rendimiento reales y explica las decisiones técnicas.

## 2. Objetivos

1. Feed vertical de tráilers de Steam con reproducción fluida (precarga del siguiente video, sin pantallas negras, memoria controlada).
2. Feed personalizado **en el dispositivo** según el comportamiento del usuario, con mezcla equilibrada al principio y exploración permanente.
3. Filtros por categoría encima del feed.
4. Carrito propio dentro de la app, con soporte offline, sincronización y paso final a Steam.
5. Avisos push de bajada de precio / fin de oferta de juegos del carrito.
6. Disponible en Android (APK), iOS (vía Expo Go para desarrollo/demostración) y web (demo pública).
7. Presupuesto **0**: todo en planes gratuitos.
8. Terminado y presentable en **~3 meses**.

## 3. No-objetivos (fuera de alcance)

- Videos subidos por usuarios, comentarios, perfiles sociales, seguidores.
- Compra dentro de la app.
- Integración no oficial con el carrito real de Steam (usar la sesión del usuario o endpoints internos de Steam).
- Publicación en App Store / Google Play (cuestan dinero; opcional a futuro).
- Recomendación en servidor / machine learning pesado.
- Alojar o transcodificar videos propios.

## 4. Anti-objetivos (sería un fracaso aunque funcione)

- **Pedir o manejar credenciales/sesión de Steam del usuario.** Arruinaría la presentación a Valve y es un riesgo de seguridad.
- **Un feed que encierra al usuario** en lo que ya le gusta y deja de mostrar juegos nuevos (contradice el porqué del proyecto).
- **Un feed con tirones**, pantallas negras o cortes al deslizar: es la pieza estrella del portfolio.
- **Que la demo deje de funcionar** cuando un reclutador la abra meses después (datos vacíos, servicio pausado).
- Generar cualquier coste económico.

## 5. Restricciones

- **Plataforma de desarrollo:** Windows (sin Mac). iOS se compila en la nube o se prueba con Expo Go.
- **Presupuesto:** 0. Sin tarjeta en Firebase (plan Spark), repositorio público en GitHub.
- **Steam no ofrece API oficial de carrito.** Los datos de catálogo (lanzamientos, ofertas, próximos, detalles, tráilers, precios) se obtienen de los endpoints públicos de la tienda, sin clave y con límite de peticiones.
- **Límites de Firestore (Spark):** ~50.000 lecturas y ~20.000 escrituras al día, 1 GB. El feed no debe leer de Firestore.
- **GitHub Actions:** las tareas programadas se desactivan tras 60 días sin actividad en un repo público; hay que contemplarlo.
- **Tiempo:** ~3 meses.

## 6. Enfoques considerados

| Enfoque | Resumen | Por qué sí / por qué no |
|---|---|---|
| **A. Expo + Firebase (Spark) + catálogo en GitHub Pages generado por GitHub Actions** ✅ **Elegido** | La app consume un JSON estático del catálogo; Firebase solo para usuarios, carrito y push. | Gratis sin tarjeta, casi nada de servidor que mantener, no se pausa por inactividad, máximo tiempo para la app. |
| B. Expo + Supabase | Igual pero con base de datos SQL. | Mejor para historial de precios, pero el plan gratuito pausa el proyecto tras una semana sin uso (la demo moriría) y las push requieren más montaje. |
| C. Sin servidor (la app consulta Steam directo) | Lo más rápido de construir. | Sin avisos push con la app cerrada, sin carrito sincronizado y choca con los límites de Steam. Descartado. |

Otras decisiones que también cuentan como enfoque:
- **Carrito:** carrito propio en la app (elegido) frente a integración no oficial con el carrito real de Steam (descartada por fragilidad, términos de uso, riesgo de seguridad y por perjudicar la presentación a Valve).
- **Perfil del portfolio:** desarrollo móvil (elegido) frente a backend/datos.
- **Tecnología:** React Native + Expo con TypeScript (elegido) frente a Kotlin + Compose (solo Android) y Flutter (Dart, menos directo para iOS desde Windows).

## 7. Diseño

### 7.1 Arquitectura general

```
          Steam Store (endpoints públicos)
                     │
         GitHub Actions (cron, cada ~4-6 h)
         ├─ genera catalog.json ──► GitHub Pages (CDN gratis)
         └─ detecta bajadas de precio ──► Firebase Cloud Messaging / Expo Push
                                                    │
App Expo (Android / iOS / Web) ◄────────────────────┘
 ├─ descarga y cachea catalog.json
 ├─ ranking del feed en el dispositivo
 ├─ reproduce tráilers desde el CDN de Steam
 └─ Firebase Auth (anónimo → registrado) + Firestore (carrito, preferencias, token push)
```

### 7.2 Ingesta del catálogo (GitHub Actions)

- Script programado (cada 4–6 h) en el mismo repo.
- Obtiene tres grupos: **recién lanzados**, **en oferta**, **próximos lanzamientos**, y para cada juego sus detalles: nombre, appid, etiquetas/géneros, fecha de lanzamiento, precio, descuento, fin de oferta si existe, imagen de portada y URLs de tráilers.
- Respeta los límites de Steam: peticiones espaciadas, reintentos con espera, y caché de detalles ya conocidos (solo se piden de nuevo los precios).
- Descarta juegos sin tráiler.
- **Excluye contenido adulto/explícito**: juegos con descriptores de contenido sexual (ids 3 y 4 de Steam). Los juegos con restricción de edad solo por violencia sí entran.
- **Filtro de calidad**: los juegos ya lanzados y en oferta deben superar un mínimo (p. ej. un número pequeño de reseñas; umbral exacto a ajustar). Los juegos recién lanzados sin reseñas todavía entran en una **cuota reservada** del feed (ver 7.4), para que los indies nuevos tengan visibilidad sin llenar el feed.
- **Tamaño del catálogo:** del orden de 500–1.500 juegos, lo que obliga a recorrer los resultados de búsqueda de Steam y no solo las listas destacadas (que traen unas pocas decenas). El constructor ajusta la cifra según el tiempo de ejecución y los límites de Steam.
- Publica `catalog.json` (y opcionalmente fragmentos) en GitHub Pages, con un campo de versión/fecha.

#### Regiones y monedas

- **El usuario elige su región** para ver precios y ofertas en su moneda.
- Para no multiplicar el trabajo contra los límites de Steam, se separan los datos:
  - **Catálogo base** (nombre, etiquetas, tráilers, fechas): uno solo, independiente de la región.
  - **Precios por región**: un archivo ligero por región (`prices/<region>.json`) con precio, descuento y fin de oferta. Los precios pueden pedirse a Steam en lotes de muchos juegos por petición, así que cada región extra cuesta poco.
- **Lista cerrada de regiones soportadas**, del orden de 10–15, que cubran las monedas principales (EUR, USD, GBP, MXN, ARS, CLP, COP, BRL, …). Lista exacta a cargo del constructor.
- Si un juego no está a la venta en la región elegida, no aparece en el feed de ese usuario.
- **Región por defecto:** se deduce del idioma/región del dispositivo y se puede cambiar en ajustes. Se guarda en local y, si hay cuenta, en Firestore (el script de avisos la necesita para comparar precios en la moneda correcta).
- El historial de precios para los avisos se guarda por región.
- Guarda un historial de precios mínimo en el propio repo (para detectar bajadas entre ejecuciones).
- Detecta bajadas de precio/fines de oferta de juegos que estén en algún carrito y envía las notificaciones (Admin SDK con credencial guardada como *secret* de GitHub).
- Mantener vivo el cron: el propio workflow hace un commit periódico (p. ej. el historial de precios) para que el repo no quede inactivo 60 días.

### 7.3 Feed (pieza estrella)

- Lista vertical a pantalla completa, un video por pantalla, con *snap* al deslizar.
- Reproducción con `expo-video`; lista virtualizada (FlashList o equivalente).
- **Precarga** del siguiente (y opcionalmente el anterior) video; **liberación** de reproductores lejanos para controlar memoria.
- Autoplay al entrar en pantalla, pausa al salir; silenciado/sonido con un toque.
- Superpuesto al video: nombre del juego, precio, descuento, etiquetas, fecha de lanzamiento, botón de carrito.
- **Interacciones:** doble toque o botón → añadir al carrito con animación; botón para abrir ficha ampliada.
- Objetivos de rendimiento a medir y documentar en el README (p. ej. tiempo hasta primer fotograma, fotogramas perdidos al deslizar, memoria). Las cifras objetivo exactas las fija el constructor tras la primera medición.

### 7.4 Personalización (en el dispositivo)

- **Arranque en frío:** mezcla aproximada **40 % recién lanzados / 40 % en oferta / 20 % próximos**.
- **Señales:**
  - Positivas: ver el video completo o casi, repetirlo, añadir al carrito, filtrar repetidamente por una categoría.
  - Negativa: saltarlo en menos de ~2 segundos.
- Cada señal ajusta un peso por etiqueta/género del juego; el feed se ordena por la puntuación resultante.
- **Exploración permanente:** ~20 % de los huecos para juegos fuera de los gustos detectados, priorizando juegos nuevos.
- **Cuota de indies sin reseñas:** parte de esa exploración se reserva para juegos recién lanzados que aún no superan el filtro de calidad (ver 7.2).
- No repetir juegos ya vistos recientemente.
- Los pesos se guardan localmente (y opcionalmente se sincronizan en Firestore para usuarios registrados).
- Todos los porcentajes y umbrales son parámetros ajustables.

### 7.5 Filtros por categoría

- Fila de chips arriba del feed: géneros (Acción, RPG, Estrategia, …), **Indie**, **Solo ofertas**, **Nuevos**, **Próximamente**.
- Con un filtro activo, el algoritmo sigue ordenando pero solo dentro de esa categoría.

### 7.6 Carrito propio

- Añadir/quitar desde el feed o la ficha; vista de carrito con juego, precio actual, descuento y total estimado.
- Funciona **offline** (almacenamiento local) y se **sincroniza** con Firestore cuando hay conexión.
- Botón **"Llevar a Steam" = recorrido guiado dentro de la app**. Steam no tiene ningún enlace público que meta varios juegos en el carrito, así que:
  - Se abre la tienda real de Steam en un **navegador embebido** (WebView) dentro de la app, con una **barra propia** encima: "Juego 2 de 5 · Siguiente →".
  - El usuario inicia sesión en la página oficial de Steam (si no lo estaba) y pulsa el botón **"Añadir al carrito" de Steam**. Con "Siguiente" la app navega a la página del siguiente juego; al terminar, abre el carrito de Steam para pagar.
  - **Límites estrictos:** la app **no lee, guarda ni envía** cookies o sesión de Steam, **no inyecta código** ni pulsa botones por el usuario. Solo navega entre URLs públicas de la tienda. Esto mantiene el anti-objetivo de la sección 4.
  - Cada juego queda marcado como "llevado a Steam" en el carrito de la app.
  - **En la versión web**, Steam no permite mostrarse dentro de otra página, así que el recorrido abre cada juego en una pestaña nueva con la misma barra de progreso en la app.
  - El README y la presentación a Valve lo explican como "este flujo ya existe; con una API oficial sería un solo toque".
- Cada elemento del carrito guarda el **precio en el momento de añadirlo** (necesario para los avisos).
- **Capa de integración separada** (interfaz `StoreCartProvider` o similar) con:
  - Implementación actual: carrito local + paso final a Steam.
  - Implementación futura: servicio oficial de carrito de Steam, si existiera. La UI no cambia.

### 7.7 Notificaciones

- Avisos cuando baja el precio de un juego del carrito o cuando una oferta está por terminar.
- Envío desde el script de GitHub Actions mediante **Expo Push**; la app registra su token push en Firestore.
- **Al tocar la notificación** se abre directamente la página de **ese juego** en Steam dentro del navegador embebido, listo para añadirlo al carrito. Si la notificación agrupa varios juegos, abre el carrito de la app con esos juegos destacados.
- **Reglas** *(ajustables)*: aviso si el precio actual es al menos un 10 % menor que el precio al añadirlo al carrito; aviso de fin de oferta ~24 h antes si se conoce la fecha de fin; máximo 1 notificación por usuario y día (agrupando juegos).
- **Solo en Android** (compilación de desarrollo/APK). No disponible en web ni en iOS: Expo Go ya no admite push remotas, y las push en iOS requieren la cuenta de Apple de pago (aceptado por presupuesto 0).

### 7.8 Usuarios

- La app arranca directo en el feed con **cuenta anónima** (Firebase Auth).
- Registro opcional (correo o Google) solo para conservar carrito/preferencias entre dispositivos; vincula la cuenta anónima.

### 7.9 Idioma

- App **bilingüe inglés/español** con internacionalización desde el inicio; idioma según el dispositivo, cambiable en ajustes. Inglés por el público objetivo (reclutadores internacionales, Valve), español por el autor.
- Los textos de Steam (descripciones, etiquetas) se muestran en inglés en la primera versión.

### 7.10 Distribución (coste 0)

- **Android:** APK compilado con EAS Build (plan gratuito) publicado en GitHub Releases.
- **iOS:** de mejor esfuerzo, con Expo Go (sin cuenta de Apple de pago): feed, filtros, carrito y cuenta anónima/correo. Sin push ni inicio de sesión con Google. (Forzado por el presupuesto 0.)
- **Compatibilidad:** como la app debe funcionar en Expo Go y en web, se usa el **SDK de JavaScript de Firebase** (no `@react-native-firebase`). Android es la plataforma principal y usa una compilación propia (EAS) que añade las push.
- **Web:** exportación web de Expo publicada en GitHub Pages como demo pública para reclutadores.
- README con video/GIF de demostración, arquitectura, decisiones y métricas.

### 7.11 Plan temporal orientativo (3 meses)

- **Mes 1:** script de ingesta + `catalog.json` en GitHub Pages; app con feed de video fluido y overlay de información.
- **Mes 2:** carrito (offline + sincronización), filtros, personalización en el dispositivo, usuarios anónimos/registrados.
- **Mes 3:** notificaciones, pulido de animaciones y gestos, medición de rendimiento, tests, versión web, APK, README y demo.

## 8. Decisiones principales

- App tipo feed solo de videojuegos, foco en visibilizar juegos nuevos y ofertas.
- Objetivo: portfolio de **desarrollador móvil**; posible presentación a Steam.
- **Carrito propio** en la app (no integración no oficial con Steam).
- **React Native + Expo**, multiplataforma.
- Mezcla equilibrada al inicio que se personaliza con el uso; filtros por categoría.
- Enfoque **A** (Expo + Firebase Spark + catálogo en GitHub Pages vía GitHub Actions).
- Presupuesto 0; plazo ~3 meses.
- El usuario elige su región para ver precios y ofertas en su moneda.
- Filtro de calidad con cuota reservada para indies nuevos sin reseñas.
- "Llevar a Steam" como recorrido guiado en navegador embebido; las notificaciones de precio abren directamente ese juego en Steam.

## 9. Valores por defecto (ajustables)

- Videos = tráilers oficiales de Steam, reproducidos desde su CDN.
- Porcentajes 40/40/20, exploración ~20 %, umbral de salto ~2 s.
- Personalización en el dispositivo.
- Filtros como señal de interés.
- Cuenta anónima por defecto.
- Avisos de bajada de precio / fin de oferta.
- Demo web en GitHub Pages; APK en GitHub Releases.

## 10. Lo que queda al constructor

- Estructura de carpetas, gestión de estado, navegación y librerías concretas (más allá de Expo, `expo-video`, Firebase).
- Formato exacto de `catalog.json`, tamaño y fragmentación.
- Fórmula de puntuación exacta del algoritmo.
- Endpoints concretos de Steam a usar y su frecuencia exacta.
- Estrategia de tests y herramientas de medición de rendimiento.
- Diseño visual (dentro del espíritu "feed de video a pantalla completa").
