# Paquete 1: gestos y reproducción — plan de implementación

> Las tareas usan casillas (`- [ ]`) para seguir el progreso. Cada tarea termina con tests en verde, revisión y commit.

**Objetivo:** 2x al mantener pulsado, menú con velocidad y "No me interesa", línea de tiempo, pantalla completa y zoom que oculta el panel.

**Arquitectura:**
- La velocidad de sesión vive en un proveedor global (`PlaybackProvider`), igual que `MuteProvider`.
- `TrailerPlayer` recibe `rate`, `seekTo` y la orden de pantalla completa.
- En el feed, los gestos se montan con `react-native-gesture-handler` en `TrailerItem`.
- La barra y el botón de pantalla completa son componentes que comparten el feed y `GameDetailsView`.

**Tecnología:** Expo SDK 58, `expo-video`, `react-native-gesture-handler` y `react-native-reanimated` (versiones del SDK), TypeScript strict y Jest.

**Diseño:** [docs/specs/2026-12-12-gestos-y-reproduccion-design.md](../specs/2026-12-12-gestos-y-reproduccion-design.md)

## Global Constraints

- **Dependencias nuevas:** solo `react-native-gesture-handler`, `react-native-reanimated` y `react-native-worklets` (si la exige). Se instalan con `EXPO_OFFLINE=1 npx expo install …`, que toma las versiones de `node_modules/expo/bundledNativeModules.json`:
  - gesture-handler `~3.3.0`
  - reanimated `4.7.1`
  - worklets `0.13.0`
- **Velocidades:** `[0.5, 1, 1.25, 1.5, 2]`. Por defecto `1`. La de mantener pulsado es `2`. No se guardan.
- **Franjas de 2x:** el 20 % del ancho a cada lado. El resto es la zona del menú.
- **Zoom:** de `1` a `3`. Con zoom mayor que `1.01` se oculta el panel y se bloquea el deslizamiento de la lista.
- **Textos** en `src/i18n/strings.ts` (en/es):
  - `speed`: 'Speed' / 'Velocidad'
  - `normalSpeed`: 'Normal' / 'Normal'
  - `fullScreen`: 'Full screen' / 'Pantalla completa'
  - `formatTime(s)`: 'm:ss'
  - Se reutilizan `notInterested` y `cancel`.
- **Gestos actuales intactos:** toque = pausa, doble toque = carrito, deslizar = siguiente.
- TypeScript strict. Desde `mobile/` se verifica con `npx jest` y `npx tsc --noEmit`. Los tests actuales siguen en verde.
- Commits en inglés y en estilo convencional, sin líneas de coautoría.

## Review Focus

1. **Pulsación larga en un borde que termina siendo un deslizamiento:** si el dedo se mueve en vertical, gana el deslizamiento del feed, no hay 2x y la velocidad vuelve a la de sesión. Test en la tarea 3.
2. **Soltar el dedo fuera del vídeo o al cambiar de juego durante el 2x:** la velocidad vuelve siempre a la de sesión. Test en la tarea 3.
3. **Arrastrar la barra en un tráiler que aún no conoce su duración** (`duration` 0): no salta ni falla, y la barra queda vacía. Test en la tarea 2.
4. **Zoom activo al llegar un toque o un doble toque:** el toque sigue pausando y el doble toque sigue añadiendo al carrito. Mientras el zoom sea mayor que 1 no se cambia de juego. Test en la tarea 4.
5. **Salir de pantalla completa con el tráiler en pausa del usuario:** sigue en pausa en el mismo segundo. Test en la tarea 2.

---

### Task 1: Dependencias de gestos y velocidad de sesión

**Files:**
- Modify: `mobile/package.json` y `package-lock.json` (con la instalación), `mobile/app/_layout.tsx` (`GestureHandlerRootView` en la raíz y `PlaybackProvider`), `mobile/test/setup.ts` (mocks oficiales de gesture-handler y reanimated), `mobile/src/components/TrailerPlayer.tsx` (prop `rate`), `strings.ts`
- Create: `mobile/src/feed/PlaybackProvider.tsx`
- Test: `mobile/test/PlaybackProvider.test.tsx`, `mobile/test/TrailerPlayer.test.tsx` (se amplía o se crea)

**Interfaces:**
- Produces:
  ```ts
  export const SPEEDS = [0.5, 1, 1.25, 1.5, 2] as const;
  export type Speed = (typeof SPEEDS)[number];
  export function PlaybackProvider(props: { children: ReactNode }): JSX.Element;
  /** Session speed (not persisted). Outside the provider: { speed: 1, setSpeed: no-op }. */
  export function usePlayback(): { speed: Speed; setSpeed(s: Speed): void };
  // TrailerPlayer gains: rate: number  → player.playbackRate = rate
  ```

- [ ] **Step 1: Tests:**
  - `speed starts at 1 and setSpeed changes it`
  - `outside the provider speed is 1`
  - `TrailerPlayer applies rate to the player and updates it when it changes`
- [ ] **Step 2:** Ejecutar → FAIL.
- [ ] **Step 3: Implementar.**
  - Instalar con `EXPO_OFFLINE=1 npx expo install react-native-gesture-handler react-native-reanimated react-native-worklets`.
  - Revisar que `babel-preset-expo` ya incluye el plugin de worklets; si no, añadirlo según la documentación instalada.
  - Envolver la app en `GestureHandlerRootView`.
  - `TrailerItem` y `GameDetailsView` pasan `rate={speed}`.
- [ ] **Step 4:** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** `git commit -m "feat(mobile): session playback speed and gesture libraries"`

### Task 2: Línea de tiempo y pantalla completa (feed, ficha y visor)

**Files:**
- Create: `mobile/src/components/Timeline.tsx`, `mobile/src/components/FullScreenButton.tsx`
- Modify: `TrailerPlayer.tsx` (expone `seek`, el progreso y la pantalla completa), `TrailerItem.tsx`, `GameOverlay.tsx` (botón junto al de sonido), `GameDetailsView.tsx`, `strings.ts`
- Test: `mobile/test/Timeline.test.tsx`, ampliar `mobile/test/GameDetails.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  /** Thin progress bar; grows while touched; shows formatTime(current) / formatTime(duration); seeks on release. */
  export function Timeline(props: { current: number; duration: number; onSeek(seconds: number): void; onScrubbingChange?(scrubbing: boolean): void }): JSX.Element;
  export function formatTime(seconds: number): string; // 42 → '0:42', 90 → '1:30'
  ```
- **Reglas de comportamiento:**
  - `TrailerPlayer` comunica el progreso por `onProgress(current, duration)` solo cuando está activo, y acepta una referencia con `seek(seconds)` y `enterFullscreen()`.
  - La pantalla completa usa `VideoView.enterFullscreen()`, con las opciones de `fullscreenOptions` que permitan la orientación horizontal, según los tipos de `expo-video` instalados.
  - Mientras se arrastra la barra (`onScrubbingChange(true)`), la lista no se desliza: se desactiva el `scrollEnabled` de FlashList.

- [ ] **Step 1: Tests:**
  - `formatTime gives m:ss`
  - `dragging the timeline seeks to that point on release and reports scrubbing`
  - `the timeline does nothing when the duration is unknown` (Review Focus 3)
  - `while scrubbing, the feed list cannot scroll`
  - `the full screen button calls enterFullscreen on the active player`
  - `leaving full screen keeps the trailer at the same second and keeps a user pause` (Review Focus 5)
  - `the details page has the timeline and the full screen button`
- [ ] **Step 2:** Ejecutar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** `git commit -m "feat(mobile): trailer timeline and full screen"`

### Task 3: Mantener pulsado: 2x en los bordes y menú en el centro

**Files:**
- Modify: `TrailerItem.tsx` (gestos con gesture-handler: `Tap` simple y doble, compuestos con `LongPress`), `FeedView.tsx` (velocidad efectiva y "No me interesa" del menú, que reutiliza el avance animado de Descubrir), `strings.ts`
- Create: `mobile/src/components/SpeedMenu.tsx` (o se reutiliza `ActionMenu`, con las velocidades marcadas)
- Test: `mobile/test/LongPress.test.tsx`

**Interfaces:**
- Consumes: `usePlayback()` (tarea 1); el avance de "No me interesa" que ya tiene FeedView para Descubrir (`scrollToIndex` y el bloqueo de doble pulsación).
- **Reglas de comportamiento:**
  - Una pulsación larga que empieza en `x < 0.2·ancho` o en `x > 0.8·ancho` pone `rate = 2` hasta que termina o se cancela, y muestra el indicador "2x".
  - Una pulsación larga en el centro abre el menú.
  - Un movimiento vertical cancela la pulsación larga y gana el deslizamiento.
  - La pulsación larga no dispara ni el toque ni el doble toque.

- [ ] **Step 1: Tests:**
  - `holding the left or right edge plays at 2x and releasing restores the session speed`
  - `a vertical move during the hold cancels 2x and scrolls` (Review Focus 1)
  - `changing item or lifting outside while holding restores the session speed` (Review Focus 2)
  - `holding the centre opens the menu with the five speeds and the current one checked`
  - `choosing a speed changes it for every trailer`
  - `not interested from the menu hides, lowers the genres and advances` (en "Para ti")
  - `a long press does not pause or add to cart; tap and double tap still work`
- [ ] **Step 2:** Ejecutar → FAIL.
- [ ] **Step 3:** Implementar. El toque y el doble toque pasan a gestos de gesture-handler o conviven con el detector actual (`createTapDetector`), lo que sea más simple y mantenga sus tests.
- [ ] **Step 4:** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** `git commit -m "feat(mobile): hold for 2x and a long-press menu"`

### Task 4: Zoom con los dedos que oculta el panel

**Files:**
- Modify: `TrailerItem.tsx` (`Pinch` y `Pan` con reanimated sobre la capa del vídeo), `FeedList.tsx` y `FeedView.tsx` (bloqueo del deslizamiento con zoom), `GameOverlay.tsx` (se oculta), `README.md` (sección de la app: gestos nuevos), diseño (estado: IMPLEMENTADO)
- Test: `mobile/test/Zoom.test.tsx`

**Interfaces:**
- Produces: `TrailerItem` gana `onZoomChange(zoomed: boolean)`, que FeedView usa para desactivar el `scrollEnabled` de la lista.
- **Reglas de comportamiento:**
  - Escala entre `1` y `3`. Si al soltar queda por debajo de `1.01`, vuelve animada a `1`.
  - Con zoom: panel oculto (también la barra) y desplazamiento con un dedo, limitado a los bordes del vídeo ampliado.
  - Al dejar de estar activo, el zoom se reinicia.

- [ ] **Step 1: Tests:**
  - `pinching above 1 hides the overlay and locks the list; back to 1 shows it and unlocks`
  - `a tap still pauses and a double tap still adds to cart while zoomed` (Review Focus 4)
  - `zoom resets when the item stops being active`
  - `scale is clamped between 1 and 3`
- [ ] **Step 2:** Ejecutar → FAIL.
- [ ] **Step 3:** Implementar. En el README, añadir los gestos nuevos a la sección de la app. En el diseño, poner el estado `IMPLEMENTADO`.
- [ ] **Step 4: Verificación completa.** Las tres comprobaciones deben pasar:
  - `cd mobile && npx jest && npx tsc --noEmit`
  - `cd ingest && npm test`
- [ ] **Step 5:** `git commit -m "feat(mobile): pinch to zoom hides the overlay"`

### Prueba manual (autor, en iPhone)

Con Expo Go:
- **Pulsación larga:** en los bordes da 2x; en el centro abre el menú; cambiar la velocidad.
- **Barra:** arrastrarla.
- **Pantalla completa:** abrirla y girar el móvil.
- **Zoom:** ampliar y reducir, comprobando que el panel se oculta y vuelve.
- **Ficha y visor:** tienen barra, pantalla completa y velocidad.
