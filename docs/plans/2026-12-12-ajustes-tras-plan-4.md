# Ajustes tras probar el plan 4 — plan de implementación

> Las tareas usan casillas (`- [ ]`) para seguir el progreso. Cada tarea termina con tests en verde, revisión y commit.

**Objetivo:** visor horizontal de carpeta, ficha con tráiler que sirve también para juegos fuera del catálogo, menú de carpeta con pulsación larga y Discover como feed continuo.

**Arquitectura:**
- Discover deja la cola y reutiliza `FeedView`/`FeedList`, con un constructor de lotes propio y botones laterales.
- La ficha pasa a un componente `GameDetailsView`, que comparten la ruta `/game/[appid]` y el visor horizontal (`FlatList` con `horizontal` y `pagingEnabled`).
- El menú de carpeta se extrae a un hook que comparten la cuadrícula y la lista de "Guardados".

**Tecnología:** React Native + Expo SDK 58, expo-router, TypeScript strict, Jest. Sin dependencias nuevas.

**Diseño:** [docs/specs/2026-12-12-ajustes-tras-plan-4-design.md](../specs/2026-12-12-ajustes-tras-plan-4-design.md) (sustituye la sección 7.7 de [docs/specs/2026-12-10-cambios-tras-plan-3-design.md](../specs/2026-12-10-cambios-tras-plan-3-design.md)).

## Global Constraints

- Sin dependencias nuevas, coste 0, todo funciona en Expo Go. Las reglas de Firestore no cambian.
- Todos los textos propios salen de `src/i18n/strings.ts` (en/es, mismo tipo `Strings`):
  - `notInCatalog`: 'No longer in GameFeed\'s catalog' / 'Ya no está en el catálogo de GameFeed'
  - `viewOnSteam`: 'View on Steam' / 'Ver en Steam'
  - `pagerPosition(i, n)`: '2 / 5' (igual en ambos idiomas)
- "Ver en Steam" abre `https://store.steampowered.com/app/{appid}` con `Linking.openURL`.
- Señales de Discover: `interested: 3` y `notInterested: -2` (sin cambios). Se mantiene `hidden` con un máximo de 2.000 elementos.
- Discover: juegos elegibles, no ocultos, con `scoreGame(profile, g) <= 0`. Orden: primero no vistos y después vistos; dentro de cada grupo, por `|puntuación|` ascendente, con empates mezclados por `rng`.
- La clave antigua `discover:v1` de AsyncStorage se borra al arrancar.
- TypeScript `strict`. Desde `mobile/` se verifica con `npx jest` y `npx tsc --noEmit`. Los tests actuales siguen en verde, salvo los que prueban comportamiento retirado (cola, Saltar, Deshacer, Cola terminada), que se borran.
- Commits en inglés y en estilo convencional (`feat(mobile): …`), sin líneas de coautoría.

## Review Focus

1. **Visor con la lista cambiando:** si una sincronización quita o añade juegos mientras miras uno, sigues en el mismo juego (por `appid`), no en el mismo índice. Test en la tarea 4.
2. **"No me interesa" en el último juego cargado de Discover:** se cargan más y avanza; si no hay más, el juego se oculta y se ve el estado vacío, sin quedarse colgado. Test en la tarea 2.
3. **Doble pulsación de "No me interesa"** (toques rápidos): oculta un solo juego y avanza una sola vez. Test en la tarea 2.
4. **Visor abierto en un juego que no está en la carpeta** (enlace antiguo o juego recién quitado): abre en el primero; si la carpeta está vacía, se cierra. Test en la tarea 4.
5. **Ficha de un juego fuera del catálogo sin imagen guardada** (`headerImage` vacío): muestra el nombre y "Ver en Steam", sin imagen rota. Test en la tarea 3.

---

### Task 1: Lotes de Discover

**Files:**
- Modify: `mobile/src/feed/discover.ts` (se quitan `DISCOVER_SIZE`, `DiscoverQueue`, `buildDiscoverQueue` y `currentGame`)
- Test: `mobile/test/discover.test.ts` (se reescribe)

**Interfaces:**
- Produces:
  ```ts
  export interface DiscoverBatchInput {
    games: CatalogGame[]; prices: RegionPrices; platform: Platform; profile: Profile;
    shown: number[]; rng: () => number; size: number;
  }
  /** Up to `size` games not in `shown`: eligible, not hidden, score <= 0; unseen before seen, then by |score| ascending, ties shuffled. */
  export function buildDiscoverBatch(input: DiscoverBatchInput): CatalogGame[];
  ```

- [ ] **Step 1: Tests** en `discover.test.ts`:
  - `only eligible, not hidden games with a score of 0 or less`
  - `unexplored genres (score 0) come before disliked ones, the most rejected last`: tres juegos con puntuaciones 0, −1 y −5 dan el orden 0, −1, −5.
  - `unseen games come before seen ones`
  - `games already shown are not repeated, and the batch is empty when none are left`
  - `ties are shuffled with rng`: dos semillas distintas dan órdenes distintos en un empate.
  - `size caps the batch`
- [ ] **Step 2:** `npx jest test/discover.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `buildDiscoverBatch`. Si `DiscoverView` deja de compilar al quitar las exportaciones antiguas, se conservan temporalmente hasta la tarea 2.
- [ ] **Step 4:** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** `git commit -m "feat(mobile): discover batches start with unexplored genres"`

### Task 2: Discover como feed continuo

**Files:**
- Modify:
  - `mobile/src/feed/useFeed.ts`: fuente `'feed' | 'discover'`.
  - `mobile/src/components/FeedView.tsx`
  - `mobile/src/components/FeedList.tsx`: avance programático.
  - `mobile/src/components/TrailerItem.tsx` y `mobile/src/components/GameOverlay.tsx`: botones laterales de Discover.
  - `mobile/app/index.tsx`
  - `mobile/src/components/Toast.tsx`: se quita `useToastOffset` si nadie más lo usa.
  - `mobile/src/feed/ProfileProvider.tsx` o el arranque: borrar `discover:v1`.
  - `strings.ts`: se quitan los textos de la cola.
- Delete: `mobile/src/components/DiscoverView.tsx`, `mobile/src/feed/discoverStore.ts`, `mobile/src/feed/swipe.ts` (si nadie más lo usa) y sus tests.
- Test: `mobile/test/DiscoverFeed.test.tsx` (nuevo), `mobile/test/useFeed.test.ts`, `mobile/test/FeedView.test.tsx`

**Interfaces:**
- Consumes: `buildDiscoverBatch` (tarea 1); `useProfile()` → `{ record, hide, markSeen, profile }`; `useSaved().saveInterested(game)`.
- Produces:
  ```ts
  // useFeed.ts
  export type FeedSource = 'feed' | 'discover';
  interface FeedArgs { data; profile; filter; platform; rng?; source?: FeedSource } // default 'feed'
  // FeedView.tsx
  interface Props { data; filter; focused; emptyMessage; source?: FeedSource } // default 'feed'
  // FeedList.tsx
  export interface FeedListHandle { scrollToIndex(index: number): void } // animated
  ```
- Reglas de comportamiento:
  - `source: 'discover'` usa `buildDiscoverBatch` con `size = FEED_CONFIG.batchSize`.
  - Con `'discover'`, FeedView **no** quita del listado mostrado los juegos ocultos: el que ocultas se queda atrás en la lista. Con `'feed'` sigue quitándolos, como ahora.
  - Las señales automáticas (completo, repetición, salto) se registran igual en las dos fuentes.

- [ ] **Step 1: Tests** en `DiscoverFeed.test.tsx`, renderizando `app/index.tsx` en la pestaña Discover con `routerHarness`:
  - `discover shows the same vertical feed as for you, with no queue progress, skip or undo`: no aparecen "1/12", Saltar, Deshacer ni Cola terminada.
  - `not interested hides the game, lowers its genres and scrolls to the next one with animation`: `scrollToIndex(active + 1)` se llama una vez y el perfil recibe `hidden` y el delta −2.
  - `two quick taps on not interested hide one game and advance once`
  - `not interested on the last loaded game loads more and advances; with nothing left the empty state shows`
  - `interested saves to the Me interesa folder, raises its genres, marks the button and does not advance`; un segundo toque no vuelve a registrar.
  - `switching tabs keeps the position in both feeds`
  - `an old discover:v1 entry is removed at startup`
  - En `useFeed.test.ts`: `the discover source builds batches with buildDiscoverBatch and loads more`.
- [ ] **Step 2:** `npx jest test/DiscoverFeed.test.tsx test/useFeed.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
  - Los botones laterales solo aparecen con `source: 'discover'`, encima de "Guardar". El estado "Me interesa" del juego sale de que esté en la carpeta `interested`.
  - Para el avance se usa `FlashList.scrollToIndex({ index, animated: true })`.
  - Al pulsar "No me interesa" se bloquea durante el desplazamiento, para cumplir la regla de la doble pulsación.
- [ ] **Step 4:** `npx jest && npx tsc --noEmit` → PASS. `grep -rn "DiscoverView\|discoverStore\|queueDone\|anotherQueue" src app test` → sin resultados.
- [ ] **Step 5:** `git commit -m "feat(mobile): discover becomes a continuous feed"`

### Task 3: Ficha con tráiler y juegos fuera del catálogo

**Files:**
- Create: `mobile/src/components/GameDetailsView.tsx`
- Modify: `mobile/app/game/[appid].tsx` (queda como envoltorio fino), `strings.ts`
- Test: `mobile/test/GameDetails.test.tsx` (se amplía el existente, si lo hay, o se crea)

**Interfaces:**
- Consumes: `TrailerPlayer` (`{ appid, source, thumbnail, active, paused, muted, tracker, onError }`), `pickSource`, `useMute`, `usePlaybackPaused(focused)`, `useSaved().state.games`, `useCart`, `useSaveAction`.
- Produces:
  ```ts
  /** One game's details: trailer on top (tap pauses), price, cart, save; a saved game missing from the catalog shows its saved image, name, a note and "View on Steam". */
  export function GameDetailsView(props: { appid: number; active: boolean; focused: boolean }): JSX.Element;
  ```
  - `active`: es la página visible del visor. En `/game/[appid]` siempre vale `true`.
  - `focused`: la pantalla está enfocada (`useIsFocused`).

- [ ] **Step 1: Tests:**
  - `the trailer plays on top in place of the image, and a tap pauses it`
  - `the image shows when there is no trailer for the platform`
  - `a saved game missing from the catalog shows its saved image, name, the note and View on Steam, with no price or cart button`
  - `View on Steam opens https://store.steampowered.com/app/{appid}` (mock de `Linking.openURL`)
  - `a saved game missing from the catalog with no saved image shows the name and View on Steam without an image`
  - `an unknown game that is not saved still shows Game not found`
  - `the trailer does not play when active is false`
- [ ] **Step 2:** `npx jest test/GameDetails.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar `GameDetailsView` y hacer que `app/game/[appid].tsx` lo use con `active` a `true` y `focused` igual a `useIsFocused()`. Se conserva el botón «‹».
- [ ] **Step 4:** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** `git commit -m "feat(mobile): game details with the trailer on top and saved games outside the catalog"`

### Task 4: Visor horizontal de carpeta

**Files:**
- Move: `mobile/app/saved/[folder].tsx` → `mobile/app/saved/[folder]/index.tsx`
- Create: `mobile/app/saved/[folder]/[appid].tsx` (el visor), `mobile/src/saved/useFolderGames.ts`
- Modify: la cuadrícula: tocar un juego navega a `/saved/{folder}/{appid}`.
- Test: `mobile/test/FolderViewer.test.tsx`, y se ajustan los tests de la cuadrícula a la ruta nueva.

**Interfaces:**
- Consumes: `GameDetailsView` (tarea 3), `gamesIn(state, folder)`, el menú de juego que ya existe en la cuadrícula (se extrae a `useGameMenu(folder)` dentro de `useFolderGames.ts` o de un archivo propio, para que lo usen la cuadrícula y el visor).
- Produces:
  ```ts
  /** The games of a folder in grid order ('all' = every saved game), live. */
  export function useFolderGames(folder: string | 'all'): SavedGame[];
  ```
- Reglas de comportamiento:
  - El visor se declara con `<Stack.Screen options={{ presentation: 'modal' }} />`.
  - Abre en `appid`. Si ese juego no está en la carpeta, abre en el primero. Si la carpeta está vacía o borrada, se cierra con `router.back()` (o `replace` a la carpeta, si no hay historial).
  - El juego visible se recuerda por `appid`: si cambia la lista, se busca su nuevo índice. Si el juego visible desaparece, se pasa al que ocupa su índice, o al último si era el final.
  - Cabecera: «‹», el nombre y `pagerPosition(i + 1, n)`. El "⋯" abre el menú de juego de la cuadrícula.
  - Solo la página visible recibe `active: true`.

- [ ] **Step 1: Tests:**
  - `tapping a game in a folder opens the viewer on that game, with 2 / 5`
  - `swiping horizontally moves to the next and previous game` (con `onMomentumScrollEnd` y el ancho de pantalla)
  - `only the visible page plays`
  - `removing the visible game from the folder moves to the next one; an empty folder closes the viewer`
  - `a sync that removes another game keeps the same game on screen`
  - `opening the viewer on a game not in the folder starts at the first game`
  - `a game missing from the catalog shows its saved card in the viewer`
- [ ] **Step 2:** `npx jest test/FolderViewer.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar con `FlatList` (`horizontal`, `pagingEnabled`, `getItemLayout` con el ancho de pantalla e `initialScrollIndex`).
- [ ] **Step 4:** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5:** `git commit -m "feat(mobile): swipe between the games of a folder"`

### Task 5: Menú de carpeta con pulsación larga y documentación

**Files:**
- Create: `mobile/src/saved/useFolderMenu.ts` (se extrae de la cuadrícula)
- Modify: `mobile/app/saved/index.tsx`, `mobile/app/saved/[folder]/index.tsx`, `README.md`, `docs/specs/2026-12-12-ajustes-tras-plan-4-design.md` (estado: IMPLEMENTADO)
- Test: `mobile/test/SavedScreen.test.tsx` (se amplía el existente o se crea)

**Interfaces:**
- Produces:
  ```ts
  /** Menu for a folder: own folders → Rename / Delete (with confirmation); Me interesa → Empty; 'all' → null. Renders its ActionMenu and TextPrompt. */
  export function useFolderMenu(): { open(folderId: string): void; element: JSX.Element };
  ```

- [ ] **Step 1: Tests:**
  - `long-pressing an own folder in Saved offers Rename and Delete, and Delete asks to confirm`
  - `long-pressing Me interesa offers Empty only`
  - `long-pressing All saved does nothing`
  - `the ⋯ menu inside a folder still works`
- [ ] **Step 2:** `npx jest test/SavedScreen.test.tsx` → FAIL.
- [ ] **Step 3: Implementar.**
  - `useFolderMenu`: lo usan la cuadrícula y la lista.
  - README:
    - Discover como feed continuo con "Me interesa" y "No me interesa" en el lateral.
    - Visor horizontal en las carpetas, con pulsación larga para Renombrar/Borrar.
    - Se quita la cola de 12 y "Deshacer".
  - Diseño: marcar el estado como `IMPLEMENTADO`.
- [ ] **Step 4: Verificación completa.** Las tres comprobaciones deben pasar:
  - `cd mobile && npx jest && npx tsc --noEmit`
  - `cd ingest && npm test`
- [ ] **Step 5:** `git commit -m "feat(mobile): folder menu on long press, and docs for the tweaks"`

### Prueba manual (autor, en iPhone)

Con `npx expo start --tunnel` y Expo Go, comprobar:
- **Carpetas:** se pasa de un juego a otro en horizontal, deslizar hacia abajo cierra el visor y un juego fuera del catálogo muestra «Ver en Steam».
- **Guardados:** la pulsación larga en una carpeta abre Renombrar/Borrar.
- **Discover:** se desliza como «Para ti», «No me interesa» pasa al siguiente con animación y «Me interesa» guarda el juego.
