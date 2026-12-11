# Cambios tras probar el plan 3 (Plan 4 de 5) — Implementation Plan

> Las tareas usan casillas (`- [ ]`) para marcar el progreso. Cada tarea termina con sus tests en verde, `npx tsc --noEmit` sin errores, una revisión de la tarea y un commit.

**Goal:** Gestos tipo TikTok (toque = pausa, botón de silencio), guardados con carpetas sincronizados, pestañas "For you"/"Discover" con búsqueda y feed por categoría, cola de Discover, pantalla "Sin conexión" y las tres notas pendientes de ajustes y arranque.

**Architecture:** Igual que en los planes 2 y 3: la lógica es pura y se prueba sin React ni Firebase. Eso incluye el reductor de guardados, la fusión por `updatedAt`, la cola de Discover, la búsqueda y la reconciliación de ajustes. Firebase y NetInfo quedan detrás de interfaces pequeñas con versiones falsas en los tests. Los guardados son *local-first* como el carrito y comparten con él un motor de fusión genérico. La pantalla principal pasa a tener dos feeds montados ("For you" y "Discover"). El feed de categoría reutiliza el mismo componente de feed en una ruta aparte.

**Tech Stack:** Lo del plan 3 más `@react-native-community/netinfo` y `expo-splash-screen`, instalados con `npx expo install`.

**Spec:** `docs/specs/2026-12-10-cambios-tras-plan-3-design.md` (aprobado), sobre `docs/specs/2026-12-01-gamefeed-design.md`.

**Plan siguiente:** 5 — notificaciones (Expo Push, Android), inicio de sesión con Google, distribución (APK, web con hls.js), métricas y prueba de la página de pago de Steam en Android.

## Global Constraints

- Coste 0: Firestore solo para carrito, guardados, carpetas y ajustes del propio usuario. Feed, Discover y búsqueda **no leen de Firestore**.
- SDK de JavaScript de Firebase; todo debe funcionar en Expo Go.
- Dependencias nuevas solo con `npx expo install`: `@react-native-community/netinfo`, `expo-splash-screen`.
- Firestore: `users/{uid}` (campos `region`, `language`, `regionChosen`, `languageChosen`, `updatedAt`), `users/{uid}/cart/{appid}`, `users/{uid}/saved/{appid}`, `users/{uid}/folders/{id}`. Las reglas (`firebase/firestore.rules`) solo dejan al dueño y solo esos campos.
- Carpeta de sistema: `id: 'interested'`, `system: true`, `name: ''`. No se renombra ni se borra; se vacía.
- Nombre de carpeta: se recortan los espacios, de 1 a 40 caracteres. Si coincide sin distinguir mayúsculas con una carpeta viva, se reutiliza esa carpeta.
- Cola de Discover: 12 juegos. Señales `interested: 3` y `notInterested: -2`. `hidden` con un máximo de 2.000 elementos.
- Tiempos: aviso (toast) 4.000 ms; espera antes de "Sin conexión" 1.500 ms; tope de la pantalla de inicio 5.000 ms.
- Pestañas: en `{ forYou: 'For you', discover: 'Discover' }`; es `{ forYou: 'Para ti', discover: 'Descubrir' }`.
- Todos los textos propios salen de `src/i18n/strings.ts` (en/es, mismo tipo `Strings`).
- TypeScript `strict`; tests con Jest desde `mobile/`: `npx jest` y `npx tsc --noEmit`. Los 216 tests actuales siguen en verde (se adaptan solo los que prueban comportamiento que el diseño cambia).
- Commits en inglés y en estilo convencional (`feat(mobile): …`), sin líneas de coautoría.

## Review Focus

1. **Tocar "Guardar" (o "Silencio") dos veces rápido** → no cuenta como doble toque del tráiler: no añade al carrito ni pausa. (Test en Task 6.)
2. **Nombre de carpeta con espacios, repetido con otras mayúsculas o de más de 40 caracteres** → se recorta, se reutiliza la existente o se rechaza; nunca hay dos carpetas que se vean iguales. (Test en Task 3.)
3. **Cambio de región con una cola de Discover a medias** → los juegos que ya no están a la venta se saltan sin dejar una pantalla vacía; si no queda ninguno, aparece "Cola terminada". (Test en Task 10.)
4. **Búsqueda con solo espacios, acentos o mayúsculas distintas** (`"  "`, `"ACCIÓN"`, `"accion"`) → los espacios equivalen a texto vacío (menú de categorías) y los acentos o mayúsculas no cambian los resultados. (Test en Task 8.)
5. **Cerrar sesión de una cuenta registrada con guardados sin sincronizar** → los guardados de esa cuenta desaparecen del dispositivo y no pasan a la siguiente sesión (como el carrito). (Test en Task 4.)

---

## Estructura de archivos

```
firebase/firestore.rules                   + saved, folders, regionChosen/languageChosen
docs/firebase-setup.md                     + pasos para volver a pegar las reglas
README.md                                  Estado, plan 4/5, sin "uso sin conexión"
mobile/src/sync/lww.ts                     Fusión genérica por updatedAt (carrito y guardados)
mobile/src/settings/settings.ts            + languageChosen, reconcileSettings
mobile/src/settings/settingsRemote.ts      SettingsRemote (load/save users/{uid})
mobile/src/settings/SettingsProvider.tsx   Lee la nube antes de escribir
mobile/src/saved/saved.ts                  Modelo, reductor y selectores de guardados
mobile/src/saved/savedStore.ts             Persistencia local
mobile/src/saved/savedRemote.ts            SavedRemote + adaptador Firestore
mobile/src/saved/SavedProvider.tsx         Estado, persistencia, sync, señales
mobile/src/feed/MuteProvider.tsx           Silencio global
mobile/src/feed/profile.ts                 + hidden, hide/unhide
mobile/src/feed/discover.ts                Cola de Discover (pura)
mobile/src/feed/discoverStore.ts           Progreso de la cola
mobile/src/feed/search.ts                  Búsqueda (pura)
mobile/src/net/NetworkProvider.tsx         NetInfo + espera + estado online
mobile/src/components/Toast.tsx            Aviso con acción
mobile/src/components/FolderSheet.tsx      Hoja de carpetas
mobile/src/components/SaveButton.tsx       Botón Guardar del lateral
mobile/src/components/FeedView.tsx         Feed reutilizable (For you y categorías)
mobile/src/components/DiscoverView.tsx     Cola de Discover
mobile/src/components/TopBar.tsx           Búsqueda, iconos y pestañas
mobile/src/components/OfflineOverlay.tsx   Capa "Sin conexión"
mobile/app/index.tsx                       Pestañas For you / Discover
mobile/app/search.tsx, category/[key].tsx, saved/index.tsx, saved/[folder].tsx
```

---

### Task 1: Ajustes desde Firestore e idioma que sigue al móvil

**Files:**
- Modify: `mobile/src/settings/settings.ts`, `mobile/src/settings/SettingsProvider.tsx`, `mobile/src/cart/cartRemote.ts` (sale `saveSettings`), `firebase/firestore.rules`
- Create: `mobile/src/settings/settingsRemote.ts`
- Test: `mobile/test/settings.test.ts`, `mobile/test/SettingsProvider.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // settings.ts
  export interface Settings { version: 1; region: RegionCode; language: Language; regionChosen: boolean; languageChosen: boolean }
  export interface RemoteSettings { region?: RegionCode; language?: Language; regionChosen?: boolean; languageChosen?: boolean }
  /** next: ajustes a usar; push: lo que hay que escribir en la nube (null = nada). */
  export function reconcileSettings(local: Settings, remote: RemoteSettings | null): { next: Settings; push: RemoteSettings | null };
  // settingsRemote.ts
  export interface SettingsRemote {
    load(uid: string): Promise<RemoteSettings | null>;
    save(uid: string, s: Required<RemoteSettings>): Promise<void>;
  }
  export function firestoreSettingsRemote(): SettingsRemote;
  // SettingsProvider: la prop `remote` pasa a ser SettingsRemote
  ```

- [ ] **Step 1: Tests de `reconcileSettings` y de carga en `settings.test.ts`**

```ts
const local = (o: Partial<Settings> = {}): Settings => ({ version: 1, region: 'es', language: 'es', regionChosen: false, languageChosen: false, ...o });

test('cloud choice wins over detected values', () => {
  const r = reconcileSettings(local(), { region: 'mx', regionChosen: true, language: 'en', languageChosen: true });
  expect(r.next).toMatchObject({ region: 'mx', regionChosen: true, language: 'en', languageChosen: true });
  expect(r.push).toBeNull();
});
test('a hand-picked local value wins and is pushed', () => {
  const r = reconcileSettings(local({ region: 'us', regionChosen: true }), { region: 'mx', regionChosen: true });
  expect(r.next.region).toBe('us');
  expect(r.push).toMatchObject({ region: 'us', regionChosen: true });
});
test('detected values are only written when the cloud has none', () => {
  expect(reconcileSettings(local(), null).push).toEqual({ region: 'es', language: 'es', regionChosen: false, languageChosen: false });
  expect(reconcileSettings(local(), { region: 'mx', language: 'en', regionChosen: false, languageChosen: false }).push).toBeNull();
});
test('stored settings without languageChosen load as not chosen and keep following the device', async () => {
  const store = memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'es', language: 'es', regionChosen: false }) });
  const s = await loadSettings(store, local({ language: 'en' }));
  expect(s).toMatchObject({ language: 'en', languageChosen: false });
});
test('a hand-picked language survives a device change', async () => {
  const store = memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'es', language: 'es', regionChosen: false, languageChosen: true }) });
  expect((await loadSettings(store, local({ language: 'en' }))).language).toBe('es');
});
```

- [ ] **Step 2: Ejecutar y comprobar que fallan.** `npx jest test/settings.test.ts` → FAIL (`reconcileSettings` no existe / `languageChosen` undefined).

- [ ] **Step 3: Implementar en `settings.ts`.** `defaultSettings` devuelve `languageChosen: false`. `loadSettings` acepta `languageChosen` ausente (→ `false`); si es `false`, usa `fallback.language`. `reconcileSettings` aplica, por cada ajuste (`region`, `language`), la regla del spec 7.10: nube elegida y local no → nube; local elegido → local y se escribe si difiere de la nube; ninguno elegido → se escribe lo local solo si la nube no tiene valor. `push` lleva los cuatro campos cuando hay algo que escribir.

- [ ] **Step 4: Tests del proveedor en `SettingsProvider.test.tsx`** (con un `SettingsRemote` falso en memoria):
  - `reads users/{uid} before writing: a cloud region chosen by hand replaces the detected one and nothing is written` → tras la sesión lista, `settings.region === 'mx'` y `remote.saved` vacío.
  - `setLanguage marks it as chosen and writes it with languageChosen true`.
  - `a failed load writes nothing and keeps local settings` (el `load` rechaza → no hay `save`).

- [ ] **Step 5: Implementar `settingsRemote.ts` y cambiar `SettingsProvider`.** Al tener `uid`: `load` → `reconcileSettings` → aplicar `next` (y guardarlo en local) → `save(push)` si no es `null`. Después, cada cambio hecho a mano en ajustes se escribe. `setLanguage` pone `languageChosen: true`. `saveSettings` sale de `CartRemote` (y de sus tests).

- [ ] **Step 6: Reglas.** En `match /users/{uid}`, `hasOnly(['region','language','regionChosen','languageChosen','updatedAt'])` y, si están, que `regionChosen` y `languageChosen` sean `bool`.

- [ ] **Step 7: Verificar.** `npx jest && npx tsc --noEmit` → todo PASS.

- [ ] **Step 8: Revisión y commit.** `git commit -m "feat(mobile): read settings from the account and follow the device language until chosen"`

---

### Task 2: Motor de fusión genérico (carrito sin cambios de comportamiento)

**Files:**
- Create: `mobile/src/sync/lww.ts`
- Modify: `mobile/src/cart/cart.ts` (`mergeCarts` delega), `mobile/src/cart/cartSync.ts`
- Test: `mobile/test/lww.test.ts`; `mergeCarts.test.ts` y `cartSync.test.ts` sin cambios

**Interfaces:**
- Produces:
  ```ts
  export interface Versioned { updatedAt: number; deleted: boolean }
  /** Por clave gana el updatedAt mayor; un empate conserva lo local. toPush: ganadores locales distintos de la nube. */
  export function mergeLww<T extends Versioned>(local: Record<string, T>, remote: Record<string, T>, same: (a: T, b: T) => boolean): { merged: Record<string, T>; toPush: T[] };
  export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T>;
  export interface LwwRemote<T> { pull(uid: string): Promise<Record<string, T>>; push(uid: string, items: T[]): Promise<void> }
  export function syncLww<T extends Versioned>(uid: string, local: Record<string, T>, deps: { remote: LwwRemote<T>; same: (a: T, b: T) => boolean; timeoutMs?: number; isCurrent?: () => boolean }): Promise<Record<string, T>>;
  ```

- [ ] **Step 1: Tests en `lww.test.ts`** con un tipo `{ id, v, updatedAt, deleted }`: gana el más reciente; el empate conserva lo local; una marca de borrado más reciente gana a un alta antigua; `toPush` excluye los iguales; `syncLww` no empuja si `isCurrent()` devuelve `false` tras el `pull` (rechaza con `'session changed during sync'`).
- [ ] **Step 2: Ejecutar** `npx jest test/lww.test.ts` → FAIL.
- [ ] **Step 3: Implementar `lww.ts`** moviendo la lógica de `mergeCarts`/`syncCart`; `mergeCarts(local, remote)` llama a `mergeLww(local, remote, sameItem)` y `syncCart` a `syncLww`. Firmas públicas del carrito intactas.
- [ ] **Step 4: Verificar.** `npx jest && npx tsc --noEmit` → PASS (incluidos `mergeCarts`, `cartSync` y `CartProvider` sin tocarlos).
- [ ] **Step 5: Revisión y commit.** `git commit -m "refactor(mobile): extract last-write-wins merge for reuse"`

---

### Task 3: Modelo de guardados y carpetas

**Files:**
- Create: `mobile/src/saved/saved.ts`, `mobile/src/saved/savedStore.ts`, `mobile/src/saved/savedRemote.ts`
- Modify: `firebase/firestore.rules`
- Test: `mobile/test/saved.test.ts`, `mobile/test/savedStore.test.ts`

**Interfaces:**
- Consumes: `Versioned`, `mergeLww`, `LwwRemote` (Task 2).
- Produces:
  ```ts
  export const INTERESTED = 'interested';
  export const MAX_FOLDER_NAME = 40;
  export interface SavedGame extends Versioned { appid: number; name: string; headerImage: string; savedAt: number; folders: string[] }
  export interface Folder extends Versioned { id: string; name: string; system: boolean; createdAt: number }
  export interface SavedState { games: Record<string, SavedGame>; folders: Record<string, Folder> }
  export type SavedAction =
    | { type: 'save'; game: { appid: number; name: string; headerImage: string }; folders?: string[]; now: number }
    | { type: 'unsave'; appid: number; now: number }
    | { type: 'restore'; game: SavedGame; now: number }            // "Deshacer"
    | { type: 'setFolders'; appid: number; folders: string[]; now: number }
    | { type: 'createFolder'; id: string; name: string; now: number }
    | { type: 'renameFolder'; id: string; name: string; now: number }
    | { type: 'deleteFolder'; id: string; now: number }
    | { type: 'emptyFolder'; id: string; now: number }
    | { type: 'ensureInterested'; now: number }
    | { type: 'replace'; state: SavedState };
  export function emptySaved(): SavedState;
  export function savedReducer(s: SavedState, a: SavedAction): SavedState;
  export function normalizeFolderName(raw: string): string | null;     // null si queda vacío o > 40
  export function findFolderByName(s: SavedState, name: string): Folder | null;   // sin mayúsculas, solo vivas
  export function liveFolders(s: SavedState): Folder[];                // interested primero, luego por createdAt
  export function gamesIn(s: SavedState, folderId: string | 'all'): SavedGame[];  // vivos, savedAt desc; ignora carpetas borradas
  export function isSaved(s: SavedState, appid: number): boolean;
  export function mergeSaved(local: SavedState, remote: SavedState): { merged: SavedState; toPush: { games: SavedGame[]; folders: Folder[] } };
  // savedStore.ts
  export function loadSaved(store: KeyValueStore): Promise<SavedState>;   // clave 'saved:v1'; inválido → emptySaved()
  export function saveSaved(store: KeyValueStore, s: SavedState): Promise<void>;
  // savedRemote.ts
  export interface SavedRemote { pull(uid: string): Promise<SavedState>; push(uid: string, p: { games: SavedGame[]; folders: Folder[] }): Promise<void> }
  export function firestoreSavedRemote(): SavedRemote;   // un writeBatch; descarta documentos mal formados o con id ≠ appid
  ```

- [ ] **Step 1: Tests del reductor en `saved.test.ts`:**
  - `save adds to all with no folders; saving again is a no-op; unsave tombstones it`.
  - `restore brings back the game with its previous folders`.
  - `setFolders dedupes and a game can be in several folders`.
  - `deleteFolder tombstones only the folder; gamesIn ignores it without rewriting the games` → `games[k].updatedAt` sin cambios.
  - `interested cannot be renamed or deleted, only emptied; emptyFolder removes the id from each game and keeps them in all`.
  - `ensureInterested creates it once with system true and name ''`.
  - `normalizeFolderName('  Roguelikes  ') === 'Roguelikes'`, `normalizeFolderName('   ') === null`, `normalizeFolderName('x'.repeat(41)) === null`; `findFolderByName(s, 'roguelikes')` encuentra "Roguelikes" y no encuentra una carpeta borrada.
  - `createFolder with an existing name (other case) does nothing` (Review Focus 2).
  - `mergeSaved: a removal does not resurrect from an older remote copy; folders and games merge independently`.
- [ ] **Step 2: Ejecutar** `npx jest test/saved.test.ts` → FAIL.
- [ ] **Step 3: Implementar `saved.ts`.** Cada acción que cambia un juego o una carpeta pone `updatedAt: now`. `setFolders` y `save` limpian los ids de carpetas que no estén vivas. Las acciones sobre `interested` prohibidas devuelven el mismo estado.
- [ ] **Step 4: Tests de `savedStore.test.ts`:** ida y vuelta; JSON inválido → `emptySaved()`; un juego mal formado se descarta y el resto se conserva.
- [ ] **Step 5: Implementar `savedStore.ts` y `savedRemote.ts`.** Los guardas de tipo (`isSavedGame`, `isFolder`) se comparten entre los dos. Rutas: `users/{uid}/saved/{appid}`, `users/{uid}/folders/{id}`.
- [ ] **Step 6: Reglas.** `saved/{appid}`: `hasOnly(['appid','name','headerImage','savedAt','folders','updatedAt','deleted'])`, `string(appid) == appid`, `folders is list && folders.size() <= 50`, `name.size() < 300`. `folders/{id}`: `hasOnly(['id','name','system','createdAt','updatedAt','deleted'])`, `id == folderId`, `name.size() <= 40`, `system is bool`.
- [ ] **Step 7: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 8: Revisión y commit.** `git commit -m "feat(mobile): saved games and folders model with sync merge"`

---

### Task 4: `SavedProvider`

**Files:**
- Create: `mobile/src/saved/SavedProvider.tsx`
- Modify: `mobile/app/_layout.tsx` (dentro de `CartProvider`), `mobile/src/feed/config.ts` (deltas), `mobile/src/feed/profile.ts` (`SignalKind`)
- Test: `mobile/test/SavedProvider.test.tsx`

**Interfaces:**
- Consumes: Task 3; `useReadySession`, `useProfile`.
- Produces:
  ```ts
  interface SavedApi {
    state: SavedState;
    isSaved(appid: number): boolean;
    /** Guarda o quita; devuelve lo necesario para "Deshacer". */
    toggle(game: CatalogGame): { saved: boolean; undo(): void };
    save(game: CatalogGame, folders?: string[]): void;
    setFolders(appid: number, folders: string[]): void;
    createFolder(name: string): string | null;    // id de la nueva o de la existente con ese nombre; null si el nombre no vale
    renameFolder(id: string, name: string): boolean;
    deleteFolder(id: string): void;
    emptyFolder(id: string): void;
    saveInterested(game: CatalogGame): void;      // asegura la carpeta y guarda en all + interested
  }
  export function SavedProvider(props: { children: ReactNode; store?: KeyValueStore; now?: () => number; remote?: SavedRemote; newId?: () => string }): JSX.Element;
  export function useSaved(): SavedApi;
  ```
  `FEED_CONFIG.deltas` gana `save: 3, interested: 3, notInterested: -2`; `SignalKind` gana `'save' | 'interested' | 'notInterested'`.

- [ ] **Step 1: Tests en `SavedProvider.test.tsx`** (mismo estilo que `CartProvider.test.tsx`: `memoryStore`, `FakeAuthService`, un `SavedRemote` falso):
  - `toggle saves, records a 'save' signal and persists; undo restores it`.
  - `actions made before the stored state loads are replayed on top of it`.
  - `syncs with the remote when a session is ready and merges remote folders`.
  - `signing out of a registered account empties saved games on this device` (Review Focus 5).
  - `going from anonymous to registered keeps local saved games and merges them`.
  - `saveInterested creates the system folder once and puts the game in all and interested`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** con la misma estructura que `CartProvider`: cola `pending` hasta cargar, guardado con espera de 500 ms, sincronización con espera de 2.000 ms y al volver a primer plano, nunca dos a la vez, y descarte por cambio de cuenta. `newId` por defecto: `` `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` ``. Sin señal al quitar.
- [ ] **Step 4: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Revisión y commit.** `git commit -m "feat(mobile): saved games provider with local storage and account sync"`

---

### Task 5: Toque = pausa y botón de silencio

**Files:**
- Create: `mobile/src/feed/MuteProvider.tsx`
- Modify: `mobile/src/components/TrailerItem.tsx`, `GameOverlay.tsx`, `FeedList.tsx`, `mobile/app/index.tsx`, `mobile/app/_layout.tsx`
- Test: `mobile/test/TrailerItem.test.tsx`, `GameOverlay.test.tsx`, `FeedScreen.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export function MuteProvider({ children }: { children: ReactNode }): JSX.Element;  // empieza silenciado
  export function useMute(): { muted: boolean; toggleMute(): void };
  // TrailerItem: onToggleMute sale; entran userPaused: boolean y onTogglePause(): void
  // FeedList: props userPaused y onTogglePause; GameOverlay: muted + onToggleMute (botón)
  ```
  El estado `userPaused` lo tiene la pantalla del feed. Se pone a `false` cuando cambia el índice activo, y se pasa `paused || userPaused` a `useViewSession` y al reproductor.

- [ ] **Step 1: Tests:**
  - `TrailerItem`: `a single tap calls onTogglePause and not mute`; `a double tap adds to cart and does not toggle pause`; `shows the play icon while userPaused`.
  - `GameOverlay`: `the sound icon is a button that calls onToggleMute` (`getByRole('button', { name: 'Sound off' })`).
  - `FeedScreen`: `pausing then swiping starts the next trailer playing`; `time paused does not count as watching` (el `tracker` queda en pausa con `userPaused`).
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** Icono ▶ (`Ionicons "play"`, 64 px, `rgba(255,255,255,0.8)`, `pointerEvents: 'none'`). Los botones del lateral son `Pressable` propios, así que su toque no llega al detector del tráiler.
- [ ] **Step 4: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Revisión y commit.** `git commit -m "feat(mobile): tap to pause and a real mute button"`

---

### Task 6: Botón "Guardar", aviso y hoja de carpetas

**Files:**
- Create: `mobile/src/components/SaveButton.tsx`, `Toast.tsx`, `FolderSheet.tsx`
- Modify: `GameOverlay.tsx` (sale `CartButton`, entra `SaveButton` encima del silencio), `TrailerItem.tsx`, `FeedList.tsx`, `mobile/app/game/[appid].tsx`, `mobile/src/i18n/strings.ts`; borrar `CartButton.tsx` y su test
- Test: `mobile/test/SaveButton.test.tsx`, `Toast.test.tsx`, `FolderSheet.test.tsx`, `GameDetails.test.tsx`, `TrailerItem.test.tsx`

**Interfaces:**
- Consumes: `useSaved` (Task 4).
- Produces:
  ```ts
  export interface ToastAction { label: string; onPress(): void }
  export function ToastProvider({ children }: { children: ReactNode }): JSX.Element;   // en _layout, un aviso a la vez, 4000 ms
  export function useToast(): { show(message: string, action?: ToastAction): void };
  export function FolderSheet(props: { appid: number | null; onClose(): void }): JSX.Element;  // visible si appid !== null
  export function useSaveAction(): (game: CatalogGame) => void;   // toggle + aviso; lo usan lateral, ficha y Discover
  ```
  Textos nuevos (en/es): `save` ('Save'/'Guardar'), `saved` ('Saved'/'Guardado'), `savedToast` ('Saved'/'Guardado'), `chooseFolder` ('Choose folder'/'Elegir carpeta'), `removedFromSaved` ('Removed from saved'/'Quitado de guardados'), `undo` ('Undo'/'Deshacer'), `newFolder` ('New folder'/'Nueva carpeta'), `folderName` ('Folder name'/'Nombre de la carpeta'), `done` ('Done'/'Listo'), `interestedFolder` ('Interested'/'Me interesa'). `cartEmptyHint` pasa a 'Double tap a trailer or add games from their details.' / 'Toca dos veces un tráiler o añade juegos desde su ficha.'

- [ ] **Step 1: Tests:**
  - `SaveButton`: `tapping saves and shows "Saved · Choose folder"`; `tapping a saved game removes it and Undo restores it`; `two quick taps on Save never reach the trailer's double tap` (no añade al carrito; Review Focus 1).
  - `FolderSheet`: `lists folders with interested first and marks the game's folders`; `creating "  Roguelikes " adds a trimmed folder and ticks it`; `Done applies the selection with setFolders`.
  - `Toast`: `a new toast replaces the current one; it hides after 4000 ms` (temporizadores falsos).
  - `GameDetails`: `has Add to cart and Save buttons`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** Icono `bookmark-outline` / `bookmark` (relleno en `#a4d007` cuando está guardado). La hoja usa `Modal` de React Native con `animationType="slide"` y un `TextInput` para la carpeta nueva; los cambios se aplican con «Listo».
- [ ] **Step 4: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Revisión y commit.** `git commit -m "feat(mobile): save button with folders replaces the side cart button"`

---

### Task 7: Pantallas "Guardados"

**Files:**
- Create: `mobile/app/saved/index.tsx`, `mobile/app/saved/[folder].tsx`
- Modify: `mobile/src/components/HeaderActions.tsx` (icono 🔖 con `onSaved`), `strings.ts`
- Test: `mobile/test/SavedScreens.test.tsx`

**Interfaces:**
- Consumes: `useSaved`, `liveFolders`, `gamesIn`, `FolderSheet`, `PriceLine`.
- Produces: rutas `/saved` y `/saved/[folder]` (`folder` = `'all'` o id). Textos: `savedTitle`, `allSaved`, `savedEmptyHint` ('Tap 🔖 on a trailer to save it' / 'Toca 🔖 en un tráiler para guardarlo'), `folderEmpty`, `removeFromFolder`, `removeFromSaved`, `folders`, `rename`, `deleteFolder`, `emptyFolder`, `confirmDeleteFolder`, `confirmEmptyFolder`.

- [ ] **Step 1: Tests:**
  - `lists All saved first, then Interested, then user folders by creation, with counts`.
  - `a folder shows only its games in a 2-column grid with current prices; a game no longer in the catalog shows its stored name without price`.
  - `long press in a folder offers "Remove from this folder" and keeps the game in All`.
  - `Interested offers Empty but not Rename or Delete; All has no folder menu`.
  - `deleting a folder asks for confirmation and keeps its games in All`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** con `FlatList` (`numColumns={2}`) y `Alert.alert` para confirmar y renombrar (en web, `window.prompt` para renombrar, como alternativa mínima).
- [ ] **Step 4: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Revisión y commit.** `git commit -m "feat(mobile): saved screen with folders"`

---

### Task 8: Búsqueda y feed de categoría

**Files:**
- Create: `mobile/src/feed/search.ts`, `mobile/src/components/FeedView.tsx`, `mobile/app/search.tsx`, `mobile/app/category/[key].tsx`
- Modify: `mobile/app/index.tsx` (usa `FeedView` con `{ kind: 'all' }`; salen `FilterBar` y sus chips), `mobile/src/feed/filters.ts`, `strings.ts`; borrar `FilterBar.tsx` y su test
- Test: `mobile/test/search.test.ts`, `filters.test.ts`, `SearchScreen.test.tsx`, `CategoryScreen.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // filters.ts
  export function parseFilterKey(key: string): FeedFilter | null;   // inversa de filterKey; 'all' → null
  export function buildCategories(games: CatalogGame[], maxGenres?: number): FeedFilter[];  // buildChips sin 'all'
  // search.ts
  export function normalize(s: string): string;   // minúsculas, sin acentos (NFD sin \p{M}), espacios recortados
  export interface SearchResult { categories: FeedFilter[]; games: CatalogGame[] }
  export function search(q: string, input: { games: CatalogGame[]; prices: RegionPrices; platform: Platform; categories: FeedFilter[]; label(f: FeedFilter): string; limit?: number }): SearchResult;
  // FeedView.tsx: el feed completo de hoy (useFeed + useViewSession + FeedList + userPaused)
  export function FeedView(props: { data: CatalogData; filter: FeedFilter; focused: boolean; emptyMessage: string }): JSX.Element;
  ```

- [ ] **Step 1: Tests de `search.test.ts`:**
  - `empty or blank query returns all categories and no games` (`'   '`; Review Focus 4).
  - `matches without accents or case: "ACCIÓN" and "accion" find the Acción label and the same games`.
  - `categories come first; games starting with the query come before the rest, then alphabetical; at most 30`.
  - `only games eligible for the region and platform are returned; hidden games are included`.
  - `parseFilterKey(filterKey(f))` devuelve `f` para cada tipo; claves desconocidas → `null`.
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `search.ts` y `parseFilterKey`/`buildCategories`.**
- [ ] **Step 4: Tests de pantallas:**
  - `SearchScreen`: `tapping a category opens /category/<key>`; `tapping a game opens /game/<appid>`; `shows "No results for …"`.
  - `CategoryScreen`: `shows the category title and a back button`; `opening a genre records a 'filter' signal once`; `watching here changes the profile while the For you list and its position stay the same` (montar la pila con `index` y `category`, ver un juego, volver y comprobar `items` y `active` de "For you").
  - `unknown key shows the empty message with back`.
- [ ] **Step 5: Implementar `FeedView`, `search.tsx` y `category/[key].tsx`.** `FeedView` se pausa con `focused === false`. Textos: `searchPlaceholder` ('Search games…'/'Buscar juegos…'), `noResults(q)`, `categoriesTitle`.
- [ ] **Step 6: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 7: Revisión y commit.** `git commit -m "feat(mobile): search with category suggestions and a separate category feed"`

---

### Task 9: Perfil con ocultos y cola de Discover (lógica)

**Files:**
- Modify: `mobile/src/feed/profile.ts`, `profileStore.ts`, `ProfileProvider.tsx`, `ranking.ts`, `config.ts`
- Create: `mobile/src/feed/discover.ts`, `mobile/src/feed/discoverStore.ts`
- Test: `mobile/test/profile.test.ts`, `ranking.test.ts`, `discover.test.ts`, `ProfileProvider.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // profile.ts
  export interface Profile { version: 1; weights: Record<string, number>; signalCount: number; seen: number[]; hidden: number[] }
  export function hide(p: Profile, appid: number, cfg?: FeedConfig): Profile;     // máx. cfg.hiddenLimit (2000)
  export function unhide(p: Profile, appid: number): Profile;
  export function revertSignal(p: Profile, kind: SignalKind, genres: string[], cfg?: FeedConfig): Profile; // aplica -delta y resta 1 a signalCount
  // ProfileProvider: + hide(appid), unhide(appid), revert(kind, genres)
  // discover.ts
  export const DISCOVER_SIZE = 12;
  export interface DiscoverQueue { appids: number[]; index: number; interested: number }
  export function buildDiscoverQueue(input: { games: CatalogGame[]; prices: RegionPrices; platform: Platform; profile: Profile; rng: () => number; size?: number }): number[];
  export function currentGame(q: DiscoverQueue, byId: Map<number, CatalogGame>, prices: RegionPrices, platform: Platform): { queue: DiscoverQueue; game: CatalogGame | null }; // salta los no disponibles
  // discoverStore.ts — clave 'discover:v1'
  export function loadDiscover(store: KeyValueStore): Promise<DiscoverQueue | null>;
  export function saveDiscover(store: KeyValueStore, q: DiscoverQueue | null): Promise<void>;
  ```

- [ ] **Step 1: Tests:**
  - `profile`: `a stored profile without hidden loads with hidden []`; `hide keeps the newest 2000`; `revertSignal undoes applySignal within the weight limits`.
  - `ranking`: `hidden games never appear in a batch, even when filtered`.
  - `discover`: `picks only games with score <= 0, not seen, not hidden`; `tops up with the next lowest scores when fewer than 12`; `ties are shuffled with rng`; `returns [] when nothing is left`; `currentGame skips games no longer for sale in the region and reaches the end when none remain` (Review Focus 3).
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** `loadProfile` acepta `hidden` ausente (→ `[]`). `buildBatch` excluye `profile.hidden` en los candidatos. Orden de la cola: `scoreGame` ascendente, con empates barajados (Fisher–Yates con `rng` dentro de cada grupo de igual puntuación).
- [ ] **Step 4: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Revisión y commit.** `git commit -m "feat(mobile): hidden games and the discover queue"`

---

### Task 10: Pestañas "For you"/"Discover" y pantalla de Discover

**Files:**
- Create: `mobile/src/components/TopBar.tsx`, `mobile/src/components/DiscoverView.tsx`
- Modify: `mobile/app/index.tsx`, `strings.ts`
- Test: `mobile/test/DiscoverView.test.tsx`, `FeedScreen.test.tsx`

**Interfaces:**
- Consumes: Tasks 4, 5, 6, 8 y 9.
- Produces:
  ```ts
  export function TopBar(props: { tab: 'forYou' | 'discover'; onTab(t: 'forYou' | 'discover'): void }): JSX.Element; // búsqueda + 🔖 🛒 ⚙️ + pestañas
  export function DiscoverView(props: { data: CatalogData; focused: boolean; store?: KeyValueStore; rng?: () => number }): JSX.Element;
  ```
  Textos: `tabs: { forYou, discover }`, `interested` ('Interested'/'Me interesa'), `notInterested` ('Not interested'/'No me interesa'), `skip` ('Skip'/'Saltar'), `hiddenToast` ('Hidden'/'Oculto'), `savedToInterested` ('Saved to Interested'/'Guardado en Me interesa'), `queueProgress(i, n)`, `queueDone` ('Queue finished'/'Cola terminada'), `queueSummary(n)`, `anotherQueue` ('Another queue'/'Otra cola'), `nothingToDiscover`.

- [ ] **Step 1: Tests de `DiscoverView.test.tsx`:**
  - `shows "1 / 12" and the first game of a new queue; the queue is stored`.
  - `Not interested records notInterested, hides the game, marks it seen and moves on; Undo goes back, unhides it and reverts the signal`.
  - `swiping up does exactly what Not interested does; swiping down does nothing`.
  - `Interested records interested, saves to All and Interested and moves on`.
  - `Skip moves on with no signal and does not hide`.
  - `every answer (Not interested, Interested, Skip) marks the game as seen`.
  - `with no candidates left it shows the nothing-to-discover message`.
  - `no automatic view signals are recorded in Discover`.
  - `reopening resumes at the stored index`; `after a region change, unavailable games are skipped` (Review Focus 3).
  - `the last answer shows "Queue finished", the summary and Another queue, which builds a new queue`.
  - `a hidden game no longer appears in For you`.
- [ ] **Step 2: Tests de `FeedScreen.test.tsx`:** `only For you and Discover tabs are shown`; `switching tabs pauses the other feed and keeps its position`; `the search bar opens /search`.
- [ ] **Step 3: Ejecutar** → FAIL.
- [ ] **Step 4: Implementar.** `DiscoverView` muestra un solo `TrailerItem` (mismo componente: toque = pausa, doble toque = carrito, Guardar, Silencio) dentro de un detector de deslizamiento hacia arriba (`PanResponder`: `dy < -60` o velocidad `vy < -0.5`). Mientras el tráiler está montado, el `ViewTracker` mide pero no genera señales automáticas. `index.tsx` mantiene montados los dos feeds y pasa `focused` según la pestaña y el foco de la pantalla.
- [ ] **Step 5: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 6: Revisión y commit.** `git commit -m "feat(mobile): for you and discover tabs with the discovery queue"`

---

### Task 11: "Sin conexión" y pantalla de inicio sin parpadeo

**Files:**
- Create: `mobile/src/net/NetworkProvider.tsx`, `mobile/src/components/OfflineOverlay.tsx`
- Modify: `mobile/app/_layout.tsx`, `mobile/src/feed/useAppActive.ts` (pausa con la capa), `CartProvider.tsx` y `SavedProvider.tsx` (sincronizan al volver la red), `CatalogDataProvider.tsx` (reintento al volver la red), `app.json` (plugin `expo-splash-screen`), `package.json` (`npx expo install @react-native-community/netinfo expo-splash-screen`), `test/setup.ts` (mock de NetInfo con `@react-native-community/netinfo/jest/netinfo-mock.js`), `strings.ts`
- Test: `mobile/test/NetworkProvider.test.tsx`, `OfflineOverlay.test.tsx`, `RootLayout.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export interface NetSource { subscribe(cb: (s: { isConnected: boolean | null; isInternetReachable: boolean | null }) => void): () => void; refresh(): Promise<void> }
  export function NetworkProvider(props: { children: ReactNode; source?: NetSource; graceMs?: number }): JSX.Element; // graceMs 1500
  export function useNetwork(): { offline: boolean; retry(): void; onReconnect(cb: () => void): () => void };
  export function isOffline(s: { isConnected: boolean | null; isInternetReachable: boolean | null }): boolean; // false === sin red; null = con red
  ```
  Textos: `offlineTitle` ('No connection'/'Sin conexión'), `offlineHint` ('Check your connection. We will retry as soon as it is back.'/'Revisa tu conexión. Lo reintentamos en cuanto vuelva.').

- [ ] **Step 1: Tests:**
  - `NetworkProvider`: `offline only after 1500 ms without network; back online hides it at once`; `null counts as online`; `retry calls refresh`; `onReconnect fires when the network returns`.
  - `OfflineOverlay` / `RootLayout`: `the overlay covers any screen without unmounting it` (una pantalla con estado sigue con su estado tras volver la red); `starting offline with a cached catalog shows the overlay, not the feed`; `the catalog retries by itself when the network returns after an error`; `playback is paused while the overlay is shown`.
  - `the splash screen is hidden once settings are loaded and the catalog has answered, or after 5000 ms` (mock de `expo-splash-screen`).
- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.** `SplashScreen.preventAutoHideAsync()` en el módulo de `_layout.tsx`; `hideAsync()` al cumplirse la condición o a los 5.000 ms.
- [ ] **Step 4: Verificar.** `npx jest && npx tsc --noEmit` → PASS.
- [ ] **Step 5: Revisión y commit.** `git commit -m "feat(mobile): offline screen with automatic retry and a steady splash screen"`

---

### Task 12: Documentación y revisión final

**Files:**
- Modify: `README.md`, `docs/firebase-setup.md`, `docs/specs/2026-12-10-cambios-tras-plan-3-design.md` (estado: implementado)

- [ ] **Step 1: README.** Enlace a este plan como "Plan 4 de 5"; "Planes pendientes: 5 — notificaciones y distribución". Casilla del plan 4 en "Estado". La sección de la app explica pestañas, búsqueda, Discover, guardados y "Sin conexión", y elimina "para usarlos sin conexión". La sección del carrito ya no habla del botón del carrito.
- [ ] **Step 2: `docs/firebase-setup.md`.** Paso "Actualizar las reglas tras el plan 4": copiar `firebase/firestore.rules` entero en Firestore → Reglas → Publicar.
- [ ] **Step 3: Verificación completa.** `cd mobile && npx jest && npx tsc --noEmit` y `cd ingest && npm test` → todo PASS. Anotar los totales en el mensaje al autor.
- [ ] **Step 4: Revisión de toda la rama** contra el spec y la sección "Review Focus".
- [ ] **Step 5: Commit y subida.** `git commit -m "docs: document plan 4 and the new firestore rules"` y `git push origin app-changes`.
- [ ] **Step 6: Prueba manual en el móvil (autor).** `npx expo start --tunnel`: pausa con un toque, silencio, guardar y carpetas, búsqueda y feed de categoría, cola de Discover (deslizar = No me interesa, Deshacer), modo avión → "Sin conexión" → volver.
