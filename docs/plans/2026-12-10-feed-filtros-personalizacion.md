# Feed, filtros y personalización (Plan 2 de 4) — Implementation Plan

> Las tareas usan casillas (`- [ ]`) para marcar el progreso.

**Goal:** App Expo (Android/iOS vía Expo Go, y web) que descarga el catálogo publicado por la ingesta y muestra un feed vertical de tráilers a pantalla completa, con overlay de información, filtros por categoría y ranking personalizado en el dispositivo.

**Architecture:** Proyecto Expo con TypeScript y expo-router en `mobile/`. La lógica del feed (elegibilidad, filtros, perfil de gustos, señales de visionado y ranking) son funciones puras en `mobile/src/feed/`, sin React, testeadas con Jest. La E/S (descarga y caché del catálogo, persistencia del perfil) recibe sus dependencias inyectadas (`fetch`, almacén clave-valor). La UI (`mobile/src/components/`, `mobile/app/`) solo conecta estas piezas. Los tipos del catálogo se importan de `shared/` con el alias `@shared`.

**Tech Stack:** Expo SDK (la última estable al crear el proyecto), React Native, TypeScript estricto, expo-router, expo-video, @shopify/flash-list, expo-image, expo-localization, @react-native-async-storage/async-storage, @expo/vector-icons, Jest con jest-expo y @testing-library/react-native.

**Spec:** `docs/specs/2026-12-01-gamefeed-design.md` (secciones 4, 7.1, 7.3, 7.4, 7.5, "Regiones y monedas" de 7.2, 7.9 y 9). Datos de entrada: `shared/catalog.ts` y la ingesta del plan 1.

**Planes siguientes:** 3 — carrito, usuarios, región e idioma en ajustes, "Llevar a Steam" · 4 — notificaciones, distribución (APK, web en Pages con hls.js), métricas en el README.

## Global Constraints

- Coste 0. Todas las librerías deben funcionar en **Expo Go** (sin módulos nativos fuera del SDK de Expo); las dependencias se instalan con `npx expo install` para casar versiones con el SDK.
- El feed **no lee de Firestore** (en este plan no hay Firebase).
- Datos: `https://jadm03.github.io/A/public/catalog.json` y `https://jadm03.github.io/A/public/prices/<cc>.json`, `version: 1`. Si la región no tiene archivo, se usan los precios de `us`.
- Regiones soportadas (fuente única `shared/regions.ts`): `us, gb, es, mx, br, ar, cl, co, pe, ca, au, jp, pl`. Región por defecto = región del dispositivo si está en la lista; si no, `us`. (El selector de región en ajustes es del plan 3.)
- Un juego aparece solo si está a la venta en la región (`prices[appid]` existe) **o** es gratis **o** es próximo lanzamiento (`comingSoon`).
- Los videos se reproducen desde el CDN de Steam, sin re-alojar. Fuente: en nativo `hls ?? mp4`; en web solo `mp4` (los juegos solo-HLS no aparecen en web hasta que el plan 4 añada hls.js).
- Como máximo **3 reproductores montados** a la vez (activo, anterior y siguiente); el siguiente se precarga en pausa.
- Arranca **silenciado**; un toque en el video alterna sonido (estado global, no por video).
- Parámetros del feed en un único `FEED_CONFIG`, con los valores del spec: mezcla en frío **40/40/20** (nuevos/oferta/próximos), exploración **20 %**, de la cual la mitad (**10 %** del lote) es la cuota de `new-unreviewed`, salto = menos de **2000 ms**.
- Los juegos `quality: 'new-unreviewed'` entran por su cuota reservada y, además, pueden ocupar los huecos de "nuevos" (mezcla en frío y preferencia de exploración) cuando no hay suficientes juegos `ok` recién lanzados; nunca en los huecos de gustos (explotación). "Nuevo" = grupo `new` y no `comingSoon`. (Ajuste tras comprobarlo con el catálogo real: casi todos los lanzamientos recientes tienen menos de 10 reseñas.)
- Textos de Steam (nombres, géneros) en inglés. Los textos propios de la app, en inglés y centralizados en `mobile/src/copy.ts` (el plan 3 los pasa a i18n EN/ES).
- TypeScript `strict`. Node en esta máquina: en Bash, `export PATH="/c/Program Files/nodejs:$PATH"`.

## Review Focus

1. **Primera apertura sin conexión** → pantalla de error con "Retry" que funciona al volver la red; con caché previa, el feed abre desde caché sin error. (Test en Task 2.)
2. **Un tráiler no carga** (404, error del reproductor) → se ve la portada con "Trailer unavailable", el feed sigue y ese visionado **no** cuenta como salto. (Tests en Tasks 4 y 6.)
3. **Filtro sin resultados** (p. ej. "Coming soon" con región sin datos) → estado vacío con el resto de chips usables, sin pantalla negra ni bucle de carga. (Tests en Tasks 5 y 7.)
4. **Usuario que lo ha visto todo / catálogo pequeño** → el feed recicla los juegos vistos hace más tiempo y nunca se acaba. (Test en Task 5.)
5. **App a segundo plano o ficha abierta a mitad de video** → el video se pausa y el tiempo en pausa no cuenta, así que no produce "completado" ni "salto" falsos. (Test en Task 6.)

---

## Estructura de archivos

```
shared/regions.ts                    Lista de regiones (la usan ingest y app)
ingest/src/config.ts                 (modificado) regiones desde shared/regions.ts
.github/workflows/test.yml           Tests de ingest y mobile en cada push/PR
mobile/                              Proyecto Expo (blank-typescript + expo-router)
  app.json, package.json, tsconfig.json, babel.config.js, metro.config.js, jest.config.js
  app/_layout.tsx                    Providers (datos, perfil) y Stack
  app/index.tsx                      Pantalla del feed
  app/game/[appid].tsx               Ficha ampliada
  src/config.ts                      DATA_BASE_URL
  src/copy.ts                        Textos de la app (inglés)
  src/format.ts                      formatMoney
  src/data/region.ts                 defaultRegion
  src/data/catalogClient.ts          Descarga + caché (puro, deps inyectadas)
  src/data/useCatalogData.ts         Hook loading/ready/error + retry
  src/data/CatalogDataProvider.tsx   Contexto con los datos
  src/feed/config.ts                 FEED_CONFIG
  src/feed/eligibility.ts            pickSource, isEligible, isOnSale
  src/feed/filters.ts                FeedFilter, matchesFilter, buildChips
  src/feed/profile.ts                Profile, applySignal, markSeen, scoreGame
  src/feed/signals.ts                signalsForView
  src/feed/profileStore.ts           Persistencia del perfil
  src/feed/ranking.ts                buildBatch
  src/feed/viewTracker.ts            ViewTracker (tiempo visto, progreso, pausas)
  src/feed/ProfileProvider.tsx       Contexto del perfil (record, markSeen, guardado)
  src/feed/useFeed.ts                Lista de items, lotes, cambio de filtro
  src/perf/metrics.ts                Tiempo hasta primer fotograma
  src/components/FeedList.tsx, TrailerItem.tsx, TrailerPlayer.tsx,
                 GameOverlay.tsx, FilterBar.tsx, EmptyState.tsx, ErrorState.tsx
  test/*.test.ts(x)
```

---

### Task 1: Proyecto Expo, regiones compartidas y CI de tests

**Files:**
- Create: `shared/regions.ts`, `mobile/` (con `npx create-expo-app@latest mobile --template blank-typescript`), `mobile/metro.config.js`, `mobile/jest.config.js`, `mobile/src/config.ts`, `mobile/src/data/region.ts`, `mobile/app/_layout.tsx`, `mobile/app/index.tsx` (placeholder "GameFeed"), `.github/workflows/test.yml`
- Modify: `ingest/src/config.ts` (regiones), `mobile/package.json`, `mobile/app.json`, `mobile/tsconfig.json`
- Test: `mobile/test/region.test.ts`

**Interfaces:**
- Produces: `SUPPORTED_REGIONS` (`readonly` tupla con los 13 cc) y `type RegionCode` en `shared/regions.ts`; `defaultRegion(regionCode: string | null | undefined): RegionCode`; `DATA_BASE_URL = 'https://jadm03.github.io/A/public'`; alias `@shared/*` → `../shared/*` funcionando en Metro, `tsc` y Jest; `npm test` en `mobile/` = `jest`.

- [ ] **Step 1: Crear el proyecto y añadir expo-router** siguiendo la guía de instalación manual de expo-router (`npx expo install expo-router react-native-safe-area-context react-native-screens expo-linking expo-constants expo-status-bar`, `"main": "expo-router/entry"`, `"scheme": "gamefeed"` en `app.json`). Instalar también `expo-video @shopify/flash-list expo-image expo-localization @react-native-async-storage/async-storage` con `npx expo install`, y como dev `jest-expo jest @types/jest @testing-library/react-native`.
- [ ] **Step 2: Configurar el alias `@shared`**: `paths` en `tsconfig.json` e `include` de `../shared`; `watchFolders: [path.resolve(__dirname, '../shared')]` en `metro.config.js` (partiendo de `getDefaultConfig`); `moduleNameMapper: { '^@shared/(.*)$': '<rootDir>/../shared/$1' }` y `preset: 'jest-expo'` en `jest.config.js`.
- [ ] **Step 3: Crear `shared/regions.ts` y hacer que `ingest/src/config.ts` lo use** (`import { SUPPORTED_REGIONS } from '../../shared/regions.js'`, `regions: [...SUPPORTED_REGIONS]`). Verificar: en `ingest/`, `npx tsc --noEmit` y `npm test` → 63 tests en verde.
- [ ] **Step 4: Escribir el test que falla**

```ts
import { defaultRegion } from '../src/data/region';
import { SUPPORTED_REGIONS } from '@shared/regions';

test('uses the device region when supported', () => {
  expect(defaultRegion('ES')).toBe('es');
  expect(defaultRegion('mx')).toBe('mx');
});
test('falls back to us', () => {
  expect(defaultRegion('DE')).toBe('us');
  expect(defaultRegion(null)).toBe('us');
  expect(defaultRegion(undefined)).toBe('us');
});
test('shared regions are reachable through the alias', () => {
  expect(SUPPORTED_REGIONS).toHaveLength(13);
});
```

- [ ] **Step 5: Ejecutar** `npx jest test/region.test.ts` en `mobile/` → FAIL (no existe `region`).
- [ ] **Step 6: Implementar `defaultRegion`** en `mobile/src/data/region.ts` (minúsculas y comprobación de pertenencia a `SUPPORTED_REGIONS`) y `mobile/src/config.ts`.
- [ ] **Step 7: Ejecutar** `npx jest` y `npx tsc --noEmit` en `mobile/` → PASS, sin errores.
- [ ] **Step 8: Crear `.github/workflows/test.yml`**: `on: [push, pull_request]`, dos jobs en `ubuntu-latest` con Node 22 (`actions/setup-node`, caché npm por carpeta): `ingest` (`npm ci`, `npx tsc --noEmit`, `npm test`) y `mobile` (`npm ci`, `npx tsc --noEmit`, `npx jest --ci`), cada uno con `working-directory` propio.
- [ ] **Step 9: Comprobar que arranca**: `npx expo start --web` muestra el placeholder sin errores en consola.
- [ ] **Step 10: Commit**

```bash
git add shared/regions.ts ingest/src/config.ts mobile .github/workflows/test.yml
git commit -m "feat(mobile): scaffold Expo app with shared regions and test CI"
```

---

### Task 2: Descarga y caché del catálogo

**Files:**
- Create: `mobile/src/data/catalogClient.ts`, `mobile/src/data/useCatalogData.ts`
- Test: `mobile/test/catalogClient.test.ts`, `mobile/test/useCatalogData.test.tsx`

**Interfaces:**
- Consumes: `Catalog`, `RegionPrices` de `@shared/catalog`; `RegionCode`; `DATA_BASE_URL`.
- Produces:
  ```ts
  export interface KeyValueStore { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void> }
  export interface CatalogData { catalog: Catalog; prices: RegionPrices; region: RegionCode; fromCache: boolean }
  export class CatalogFormatError extends Error {}
  export function loadCached(store: KeyValueStore, region: RegionCode): Promise<CatalogData | null>
  export function fetchFresh(fetchFn: typeof fetch, store: KeyValueStore, region: RegionCode, baseUrl?: string): Promise<CatalogData>
  export type CatalogState = { status: 'loading' } | { status: 'ready'; data: CatalogData } | { status: 'error'; error: Error }
  export function useCatalogData(region: RegionCode, deps?: { fetchFn?: typeof fetch; store?: KeyValueStore }): CatalogState & { retry(): void }
  ```
  Claves de caché: `catalog:v1` y `prices:v1:<cc>`. Por defecto `fetchFn = fetch`, `store = AsyncStorage`.

- [ ] **Step 1: Escribir los tests que fallan** (`memoryStore()` = `Map` envuelto como `KeyValueStore`; `fakeFetch(routes)` responde 200 con el JSON de la ruta o 404; fixtures mínimos válidos con `version: 1`):

```ts
test('fetchFresh returns and caches catalog and region prices', async () => {
  const store = memoryStore();
  const d = await fetchFresh(fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs }), store, 'es');
  expect(d).toMatchObject({ region: 'es', fromCache: false });
  expect(await loadCached(store, 'es')).toMatchObject({ region: 'es', fromCache: true });
});
test('missing region file falls back to us prices', async () => {
  const d = await fetchFresh(fakeFetch({ '/catalog.json': catalog, '/prices/us.json': pricesUs }), memoryStore(), 'es');
  expect(d.region).toBe('us');
  expect(d.prices.currency).toBe('USD');
});
test('unknown catalog version is rejected', async () => {
  await expect(fetchFresh(fakeFetch({ '/catalog.json': { ...catalog, version: 2 }, '/prices/es.json': pricesEs }), memoryStore(), 'es'))
    .rejects.toBeInstanceOf(CatalogFormatError);
});
test('corrupted cache is discarded', async () => {
  const store = memoryStore({ 'catalog:v1': '{bad', 'prices:v1:es': JSON.stringify(pricesEs) });
  expect(await loadCached(store, 'es')).toBeNull();
  expect(await store.getItem('catalog:v1')).toBeNull();
});
```

```tsx
test('offline first launch shows error, retry recovers', async () => {
  let online = false;
  const ok = fakeFetch({ '/catalog.json': catalog, '/prices/es.json': pricesEs });
  const fetchFn = ((...a: Parameters<typeof fetch>) => online ? ok(...a) : Promise.reject(new TypeError('Network request failed'))) as typeof fetch;
  const { result } = renderHook(() => useCatalogData('es', { fetchFn, store: memoryStore() }));
  await waitFor(() => expect(result.current.status).toBe('error'));
  online = true;
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe('ready'));
});
test('offline with cache opens from cache', async () => {
  const store = memoryStore({ 'catalog:v1': JSON.stringify(catalog), 'prices:v1:es': JSON.stringify(pricesEs) });
  const { result } = renderHook(() => useCatalogData('es', { fetchFn: () => Promise.reject(new TypeError('offline')), store }));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.status === 'ready' && result.current.data.fromCache).toBe(true);
});
```

- [ ] **Step 2: Ejecutar** `npx jest test/catalogClient.test.ts test/useCatalogData.test.tsx` → FAIL.
- [ ] **Step 3: Implementar `catalogClient.ts`**. `fetchFresh` pide catálogo y precios de la región; si los precios responden no-OK y la región no es `us`, pide `us`. Valida `version === 1` y que `games`/`prices` sean del tipo esperado (si no, `CatalogFormatError`), y guarda en caché con la región real. `loadCached` lee primero la región pedida y luego `us`; si algo está corrupto o tiene otra versión, borra las claves y devuelve `null`.
- [ ] **Step 4: Implementar `useCatalogData`**: primero caché (→ `ready` si hay), después `fetchFresh` en segundo plano (→ `ready` con datos frescos). Si falla y no había datos → `error`; si ya había datos, se queda en `ready`. `retry()` vuelve a `loading` y repite el proceso.
- [ ] **Step 5: Ejecutar** los tests → PASS; `npx tsc --noEmit` limpio.
- [ ] **Step 6: Commit**

```bash
git add mobile/src/data mobile/test
git commit -m "feat(mobile): catalog download with offline cache and region fallback"
```

---

### Task 3: Elegibilidad, fuente de video y filtros

**Files:**
- Create: `mobile/src/feed/eligibility.ts`, `mobile/src/feed/filters.ts`
- Test: `mobile/test/eligibility.test.ts`, `mobile/test/filters.test.ts`

**Interfaces:**
- Consumes: `CatalogGame`, `Trailer`, `RegionPrices` de `@shared/catalog`.
- Produces:
  ```ts
  export type Platform = 'native' | 'web';
  export function pickSource(trailer: Trailer, platform: Platform): string | null
  export function isEligible(game: CatalogGame, prices: RegionPrices, platform: Platform): boolean
  export function isOnSale(game: CatalogGame, prices: RegionPrices): boolean
  export type FeedFilter = { kind: 'all' } | { kind: 'sale' } | { kind: 'new' } | { kind: 'upcoming' } | { kind: 'genre'; genre: string };
  export function matchesFilter(game: CatalogGame, filter: FeedFilter, prices: RegionPrices): boolean
  export function filterKey(f: FeedFilter): string   // 'all' | 'sale' | 'new' | 'upcoming' | 'genre:<name>'
  export function buildChips(games: CatalogGame[], maxGenres?: number): FeedFilter[]  // maxGenres por defecto 8
  ```

- [ ] **Step 1: Escribir los tests que fallan** (helper `game(overrides)` con valores por defecto válidos y `prices(map)`):

```ts
test('pickSource prefers hls on native and needs mp4 on web', () => {
  expect(pickSource({ hls: 'h', mp4: 'm', thumbnail: 't' }, 'native')).toBe('h');
  expect(pickSource({ mp4: 'm', thumbnail: 't' }, 'native')).toBe('m');
  expect(pickSource({ hls: 'h', mp4: 'm', thumbnail: 't' }, 'web')).toBe('m');
  expect(pickSource({ hls: 'h', thumbnail: 't' }, 'web')).toBeNull();
});
test('eligible if priced in region, free or upcoming', () => {
  const p = prices({ 1: { initial: 1000, final: 500, discountPercent: 50, formatted: '5,00€' } });
  expect(isEligible(game({ appid: 1 }), p, 'native')).toBe(true);
  expect(isEligible(game({ appid: 2 }), p, 'native')).toBe(false);
  expect(isEligible(game({ appid: 3, isFree: true }), p, 'native')).toBe(true);
  expect(isEligible(game({ appid: 4, comingSoon: true }), p, 'native')).toBe(true);
  expect(isEligible(game({ appid: 1, trailer: { hls: 'h', thumbnail: 't' } }), p, 'web')).toBe(false);
});
test('isOnSale uses the region discount', () => {
  const p = prices({ 1: { initial: 1000, final: 500, discountPercent: 50, formatted: '' }, 2: { initial: 1000, final: 1000, discountPercent: 0, formatted: '' } });
  expect(isOnSale(game({ appid: 1 }), p)).toBe(true);
  expect(isOnSale(game({ appid: 2 }), p)).toBe(false);
});
```

```ts
test('matchesFilter by kind', () => {
  const g = game({ appid: 1, genres: ['RPG', 'Indie'], groups: ['new'] });
  expect(matchesFilter(g, { kind: 'genre', genre: 'RPG' }, p)).toBe(true);
  expect(matchesFilter(g, { kind: 'genre', genre: 'Action' }, p)).toBe(false);
  expect(matchesFilter(g, { kind: 'new' }, p)).toBe(true);
  expect(matchesFilter(g, { kind: 'upcoming' }, p)).toBe(false);   // usa comingSoon
  expect(matchesFilter(g, { kind: 'all' }, p)).toBe(true);
});
test('buildChips: fixed chips, then Indie, then top genres by frequency', () => {
  const games = [
    ...Array.from({ length: 5 }, (_, i) => game({ appid: i, genres: ['Action', 'Indie'] })),
    ...Array.from({ length: 3 }, (_, i) => game({ appid: 10 + i, genres: ['RPG', 'Early Access', 'Free To Play'] })),
  ];
  expect(buildChips(games).map(filterKey)).toEqual(['all', 'sale', 'new', 'upcoming', 'genre:Indie', 'genre:Action', 'genre:RPG']);
});
```

- [ ] **Step 2: Ejecutar** los dos tests → FAIL.
- [ ] **Step 3: Implementar** `eligibility.ts` y `filters.ts`. `buildChips` excluye `Early Access` y `Free To Play` de los géneros, coloca `Indie` justo después de los fijos (si existe) y ordena el resto por frecuencia descendente, con el nombre como desempate.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit**

```bash
git add mobile/src/feed mobile/test
git commit -m "feat(mobile): eligibility, trailer source and category filters"
```

---

### Task 4: Perfil de gustos, señales y persistencia

**Files:**
- Create: `mobile/src/feed/config.ts`, `mobile/src/feed/profile.ts`, `mobile/src/feed/signals.ts`, `mobile/src/feed/profileStore.ts`
- Test: `mobile/test/profile.test.ts`, `mobile/test/signals.test.ts`

**Interfaces:**
- Consumes: `CatalogGame`; `KeyValueStore` (Task 2).
- Produces:
  ```ts
  export const FEED_CONFIG = {
    batchSize: 20, mix: { new: 0.4, sale: 0.4, upcoming: 0.2 },
    exploreShare: 0.2, unreviewedShare: 0.1, coldStartSignals: 8, exploitTopK: 40,
    skipMs: 2000, completeRatio: 0.9,
    deltas: { complete: 1, replay: 1.5, cart: 3, filter: 0.5, skip: -0.5 },
    weightMin: -5, weightMax: 10, seenLimit: 300, loadMoreThreshold: 5,
  } as const;
  export type FeedConfig = typeof FEED_CONFIG;
  export interface Profile { version: 1; weights: Record<string, number>; signalCount: number; seen: number[] }
  export type SignalKind = 'complete' | 'replay' | 'cart' | 'filter' | 'skip';
  export function emptyProfile(): Profile
  export function applySignal(p: Profile, kind: SignalKind, genres: string[], cfg?: FeedConfig): Profile
  export function markSeen(p: Profile, appid: number, cfg?: FeedConfig): Profile   // al final; quita duplicado; recorta a seenLimit
  export function scoreGame(p: Profile, game: CatalogGame): number                 // media de pesos de sus géneros; 0 sin géneros
  export interface ViewStats { dwellMs: number; maxProgress: number; endedCount: number; errored: boolean }
  export function signalsForView(v: ViewStats, cfg?: FeedConfig): SignalKind[]
  export function loadProfile(store: KeyValueStore): Promise<Profile>   // clave 'profile:v1'; inválido → emptyProfile()
  export function saveProfile(store: KeyValueStore, p: Profile): Promise<void>
  ```
  (`cart` se usará en el plan 3.)

- [ ] **Step 1: Escribir los tests que fallan**

```ts
test('applySignal adds the delta to each genre, clamps and counts', () => {
  let p = applySignal(emptyProfile(), 'cart', ['RPG', 'Indie']);
  expect(p.weights).toEqual({ RPG: 3, Indie: 3 });
  expect(p.signalCount).toBe(1);
  for (let i = 0; i < 10; i++) p = applySignal(p, 'cart', ['RPG']);
  expect(p.weights.RPG).toBe(10);
  for (let i = 0; i < 30; i++) p = applySignal(p, 'skip', ['Indie']);
  expect(p.weights.Indie).toBe(-5);
});
test('applySignal does not mutate its input', () => {
  const p = emptyProfile();
  applySignal(p, 'complete', ['RPG']);
  expect(p).toEqual(emptyProfile());
});
test('markSeen keeps order, dedupes and caps', () => {
  let p = emptyProfile();
  for (let i = 0; i < 305; i++) p = markSeen(p, i);
  p = markSeen(p, 10);
  expect(p.seen).toHaveLength(300);
  expect(p.seen[299]).toBe(10);
  expect(p.seen.filter(x => x === 10)).toHaveLength(1);
});
test('scoreGame is the mean genre weight', () => {
  const p = { ...emptyProfile(), weights: { RPG: 4, Action: 2 } };
  expect(scoreGame(p, game({ genres: ['RPG', 'Action', 'Puzzle'] }))).toBe(2);
  expect(scoreGame(p, game({ genres: [] }))).toBe(0);
});
test('loadProfile returns empty profile on bad data', async () => {
  expect(await loadProfile(memoryStore({ 'profile:v1': '{nope' }))).toEqual(emptyProfile());
});
```

```ts
const v = (o: Partial<ViewStats>): ViewStats => ({ dwellMs: 5000, maxProgress: 0.3, endedCount: 0, errored: false, ...o });
test('quick swipe is a skip', () => expect(signalsForView(v({ dwellMs: 1500 }))).toEqual(['skip']));
test('watched to 90% is complete', () => expect(signalsForView(v({ maxProgress: 0.92 }))).toEqual(['complete']));
test('looped twice is complete + one replay', () => expect(signalsForView(v({ endedCount: 3, maxProgress: 1 }))).toEqual(['complete', 'replay']));
test('middle ground gives nothing', () => expect(signalsForView(v({}))).toEqual([]));
test('a failed trailer never counts', () => expect(signalsForView(v({ dwellMs: 500, errored: true }))).toEqual([]));
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar** los cuatro archivos. `signalsForView`: si `errored` → `[]`; si `dwellMs < skipMs` y `endedCount === 0` → `['skip']`; si no, `complete` cuando `maxProgress >= completeRatio` o `endedCount >= 1`, y un único `replay` cuando `endedCount >= 2`.
- [ ] **Step 4: Ejecutar** → PASS.
- [ ] **Step 5: Commit**

```bash
git add mobile/src/feed mobile/test
git commit -m "feat(mobile): on-device taste profile and viewing signals"
```

---

### Task 5: Ranking por lotes

**Files:**
- Create: `mobile/src/feed/ranking.ts`
- Test: `mobile/test/ranking.test.ts`

**Interfaces:**
- Consumes: `isEligible`, `isOnSale`, `matchesFilter`, `FeedFilter`, `Platform` (Task 3); `Profile`, `scoreGame`, `FEED_CONFIG` (Task 4).
- Produces:
  ```ts
  export interface BatchInput {
    games: CatalogGame[]; prices: RegionPrices; profile: Profile; filter: FeedFilter; platform: Platform;
    shown: number[];          // appids ya mostrados en esta sesión, en orden
    rng: () => number;        // Math.random en producción; con semilla en tests
    cfg?: FeedConfig;
  }
  export function buildBatch(input: BatchInput): CatalogGame[]
  ```

**Algoritmo** (lo que tests y firma no fijan):
1. Candidatos = juegos elegibles que pasan el filtro. Se reparten en tres capas: **frescos** (ni en `shown` ni en `profile.seen`), **vistos** (en `profile.seen` pero no en `shown`, del más antiguo al más reciente) y **mostrados** (en `shown`, del más antiguo al más reciente). Siempre se agota una capa antes de pasar a la siguiente, así el feed nunca se acaba. El primer juego del lote no puede ser el último de `shown`.
2. Huecos para n = `batchSize`: `unreviewed = round(n·unreviewedShare)` (2), `explore = round(n·exploreShare) − unreviewed` (2), `main = n − unreviewed − explore` (16). Los huecos `unreviewed` solo se llenan con `quality: 'new-unreviewed'`; los demás solo con `'ok'`.
3. **En frío** (`profile.signalCount < coldStartSignals`): los huecos `main + explore` (18) se reparten según `mix` con el método del mayor resto (7 nuevos / 7 oferta / 4 próximos). Los pools son: nuevos = `groups` incluye `'new'`; oferta = `isOnSale`; próximos = `comingSoon`. Se elige al azar dentro de cada pool.
4. **En caliente**: `main` se elige al azar entre los `exploitTopK` candidatos `ok` con mayor `scoreGame`. `explore` se elige entre candidatos `ok` con puntuación ≤ 0, primero los del grupo `'new'` y luego cualquiera.
5. Si un pool se queda corto, sus huecos se rellenan con cualquier candidato `ok` y, si aún faltan, con `new-unreviewed`. El lote nunca repite juegos y tiene `min(n, candidatos)` elementos. Los juegos de `explore` y `unreviewed` se intercalan repartidos por el lote, no agrupados al final.

- [ ] **Step 1: Escribir los tests que fallan.** El catálogo sintético es disjunto: 60 `new` ok (género `Action`), 60 en oferta ok (`Action`), 30 `comingSoon` ok (`Action`), 30 `new-unreviewed` (`Puzzle`) y 50 `RPG` ok del grupo `new`. Todos tienen precio en la región salvo los próximos. Los de oferta tienen `discountPercent > 0` y `groups: ['sale']`; los demás tienen `discountPercent: 0`. `base` = `{ games: catalog, prices, profile: emptyProfile(), filter: { kind: 'all' }, platform: 'native', shown: [], rng: seeded(42) }`. `seeded(42)` es un rng determinista (mulberry32). El catálogo y su helper se colocan en `mobile/test/fixtures.ts` para reutilizarlos en la Task 6.

```ts
test('cold start: 40/40/20 mix plus 2 unreviewed', () => {
  const b = buildBatch({ ...base, profile: emptyProfile(), games: coldCatalog });   // coldCatalog sin los RPG
  expect(b).toHaveLength(20);
  expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
  const ok = b.filter(g => g.quality === 'ok');
  expect(ok.filter(g => g.groups.includes('new'))).toHaveLength(7);
  expect(ok.filter(g => isOnSale(g, prices))).toHaveLength(7);
  expect(ok.filter(g => g.comingSoon)).toHaveLength(4);
});
test('warm: exploits liked genre, keeps exploration and unreviewed quota', () => {
  const profile = { ...emptyProfile(), weights: { RPG: 5 }, signalCount: 20 };
  const b = buildBatch({ ...base, profile });
  expect(b.filter(g => g.genres.includes('RPG'))).toHaveLength(16);
  expect(b.filter(g => g.quality === 'ok' && !g.genres.includes('RPG'))).toHaveLength(2);
  expect(b.filter(g => g.quality === 'new-unreviewed')).toHaveLength(2);
});
test('genre filter keeps only that genre', () => {
  const b = buildBatch({ ...base, filter: { kind: 'genre', genre: 'RPG' } });
  expect(b.length).toBeGreaterThan(0);
  expect(b.every(g => g.genres.includes('RPG'))).toBe(true);
});
test('no duplicates, nothing ineligible, nothing already shown while fresh remain', () => {
  const shown = catalog.slice(0, 40).map(g => g.appid);
  const b = buildBatch({ ...base, shown });
  expect(new Set(b.map(g => g.appid)).size).toBe(b.length);
  expect(b.some(g => shown.includes(g.appid))).toBe(false);
  expect(b.every(g => isEligible(g, prices, 'native'))).toBe(true);
});
test('everything seen: recycles instead of ending', () => {
  const few = catalog.slice(0, 5);
  const profile = { ...emptyProfile(), seen: few.map(g => g.appid) };
  expect(buildBatch({ ...base, games: few, profile, shown: few.map(g => g.appid) })).toHaveLength(5);
});
test('filter with no matches returns an empty batch', () => {
  expect(buildBatch({ ...base, filter: { kind: 'genre', genre: 'Racing' } })).toEqual([]);
});
```

- [ ] **Step 2: Ejecutar** `npx jest test/ranking.test.ts` → FAIL.
- [ ] **Step 3: Implementar `buildBatch`** según el algoritmo.
- [ ] **Step 4: Ejecutar** → PASS (además, toda la suite en verde).
- [ ] **Step 5: Commit**

```bash
git add mobile/src/feed/ranking.ts mobile/test/ranking.test.ts
git commit -m "feat(mobile): batch ranking with cold-start mix, exploration and unreviewed quota"
```

---

### Task 6: Feed vertical con reproducción y precarga

**Files:**
- Create: `mobile/src/feed/viewTracker.ts`, `mobile/src/feed/ProfileProvider.tsx`, `mobile/src/feed/useFeed.ts`, `mobile/src/data/CatalogDataProvider.tsx`, `mobile/src/perf/metrics.ts`, `mobile/src/components/FeedList.tsx`, `mobile/src/components/TrailerItem.tsx`, `mobile/src/components/TrailerPlayer.tsx`
- Modify: `mobile/app/_layout.tsx`, `mobile/app/index.tsx`
- Test: `mobile/test/viewTracker.test.ts`, `mobile/test/metrics.test.ts`, `mobile/test/useFeed.test.tsx`, `mobile/test/TrailerItem.test.tsx`

**Interfaces:**
- Consumes: `useCatalogData`, `CatalogData` (Task 2); `pickSource`, `FeedFilter`, `Platform` (Task 3); `Profile`, `applySignal`, `markSeen`, `signalsForView`, `loadProfile`, `saveProfile`, `FEED_CONFIG` (Task 4); `buildBatch` (Task 5); `defaultRegion` (Task 1).
- Produces:
  ```ts
  export class ViewTracker {
    constructor(now?: () => number);
    start(appid: number): void;            // si había uno activo, lo descarta (llamar antes a finish)
    progress(ratio: number): void; ended(): void; errored(): void;
    pause(): void; resume(): void;         // el tiempo en pausa no suma a dwellMs
    finish(): { appid: number; stats: ViewStats } | null;
  }
  export function summarize(samples: number[]): { count: number; median: number; p90: number }
  export function recordFirstFrame(appid: number, ms: number): void   // en __DEV__ loguea summarize cada 20 muestras
  // ProfileProvider: useProfile(): { profile: Profile; record(kind: SignalKind, genres: string[]): void; markSeen(appid: number): void }
  //   carga con loadProfile al montar y guarda con saveProfile (debounce de 1 s)
  // CatalogDataProvider: useCatalog(): CatalogState & { retry(): void }   (región = defaultRegion(getLocales()[0]?.regionCode))
  export function useFeed(args: { data: CatalogData; profile: Profile; filter: FeedFilter; platform: Platform; rng?: () => number }):
    { items: CatalogGame[]; loadMore(): void }
  // TrailerItem props: { game: CatalogGame; prices: RegionPrices; height: number; mounted: boolean; active: boolean; muted: boolean;
  //   paused: boolean; onToggleMute(): void; tracker: ViewTracker; platform: Platform }
  ```

- [ ] **Step 1: Escribir los tests que fallan**

```ts
test('dwell excludes paused time and keeps max progress', () => {
  let t = 0; const tr = new ViewTracker(() => t);
  tr.start(7); t = 1000; tr.progress(0.5); tr.pause(); t = 60000; tr.resume(); t = 61500; tr.progress(0.3);
  expect(tr.finish()).toEqual({ appid: 7, stats: { dwellMs: 2500, maxProgress: 0.5, endedCount: 0, errored: false } });
  expect(tr.finish()).toBeNull();
});
test('ended and errored are recorded', () => {
  const tr = new ViewTracker(() => 0); tr.start(1); tr.ended(); tr.ended(); tr.errored();
  expect(tr.finish()?.stats).toMatchObject({ endedCount: 2, errored: true });
});
test('summarize', () => expect(summarize([100, 300, 200, 400, 1000])).toEqual({ count: 5, median: 300, p90: 1000 }));
```

```tsx
test('useFeed loads a batch, appends without duplicates and resets on filter change', () => {
  const { result, rerender } = renderHook((p) => useFeed(p), { initialProps: { data, profile: emptyProfile(), filter: { kind: 'all' } as FeedFilter, platform: 'native' as Platform, rng: seeded(1) } });
  expect(result.current.items).toHaveLength(20);
  act(() => result.current.loadMore());
  expect(new Set(result.current.items.map(g => g.appid)).size).toBe(40);
  rerender({ data, profile: emptyProfile(), filter: { kind: 'upcoming' }, platform: 'native', rng: seeded(1) });
  expect(result.current.items.every(g => g.comingSoon)).toBe(true);
});
```

`data` = `{ catalog: { version: 1, generatedAt: '', games: catalog }, prices, region: 'us', fromCache: false }` con el catálogo de `test/fixtures.ts`.

`TrailerItem.test.tsx`: se mockea `expo-video` en `mobile/__mocks__/expo-video.tsx`, al lado de `node_modules`, para que Jest lo use automáticamente también en la Task 7. Cada llamada crea un reproductor falso nuevo y lo registra para poder inspeccionarlo (un `useVideoPlayer` que devuelve un objeto con `play`, `pause`, `addListener`, `loop`, `muted` y `status`, más un `VideoView` simulado):

```tsx
test('far items show only the thumbnail', () => {
  render(<TrailerItem {...props} mounted={false} active={false} />);
  expect(screen.queryByTestId('video-view')).toBeNull();
  expect(screen.getByTestId('thumbnail')).toBeTruthy();
});
test('active item plays, preloaded neighbour stays paused', () => {
  render(<TrailerItem {...props} mounted active />);
  expect(fakePlayer.play).toHaveBeenCalled();
  render(<TrailerItem {...props} mounted active={false} />);
  expect(fakePlayer2.play).not.toHaveBeenCalled();
});
test('player error shows thumbnail with "Trailer unavailable" and marks the view as errored', () => {
  render(<TrailerItem {...props} mounted active />);
  act(() => emitStatus('error'));
  expect(screen.getByText(copy.trailerUnavailable)).toBeTruthy();
  expect(props.tracker.errored).toHaveBeenCalled();
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `ViewTracker`, `metrics`, `ProfileProvider`, `CatalogDataProvider` y `useFeed`.** `useFeed` guarda los items en estado y la lista `shown` en una ref. Pide el primer lote con `buildBatch` y añade otro en cada `loadMore`. Al cambiar el filtro, o al llegar datos nuevos con el feed aún vacío, rehace la lista. Los items que ya se ven no cambian aunque cambie el perfil.
- [ ] **Step 4: Implementar `TrailerPlayer` y `TrailerItem`.** El reproductor se crea con `useVideoPlayer(source)`, con `loop = true` y `timeUpdateEventInterval = 0.25`. Debe reproducir solo si `active && !paused`; si no, queda en pausa. Escucha `timeUpdate` (→ `tracker.progress(currentTime/duration)`), `playToEnd` (→ `tracker.ended()`) y `statusChange` con `error` (→ `tracker.errored()` y portada con `copy.trailerUnavailable`). En `VideoView` se usan `nativeControls={false}` y `contentFit="cover"`, y `onFirstFrameRender` envía a `recordFirstFrame` el tiempo desde que el item pasó a activo. Si `!mounted`, solo se muestra la portada (`expo-image`, `trailer.thumbnail`). Un toque llama a `onToggleMute`. `copy.trailerUnavailable = 'Trailer unavailable'` en `src/copy.ts`.
- [ ] **Step 5: Implementar `FeedList` y la pantalla `app/index.tsx`.**
  - `FlashList` con `pagingEnabled`, la altura de cada item igual a la del contenedor (medida con `onLayout`) y sin indicador de scroll.
  - El índice activo sale de `round(offsetY / height)` en `onMomentumScrollEnd`.
  - `mounted = |i − active| <= 1`.
  - Cuando cambia el activo: `tracker.finish()` → `signalsForView` → `record(kind, game.genres)` por cada señal y `markSeen(appid)`; después `tracker.start(nuevo)`.
  - `loadMore` se dispara cuando `active >= items.length − loadMoreThreshold`.
  - `paused = AppState !== 'active' || !useIsFocused()`, y lo mismo se aplica a `tracker.pause()`/`resume()`.
  - `muted` es estado de la pantalla y empieza en `true`.
  - `Platform.OS === 'web' ? 'web' : 'native'`.
  - Estados: `loading` → indicador centrado; `error` → reintento simple (el diseño final lo hace la Task 7).
- [ ] **Step 6: Ejecutar** `npx jest` y `npx tsc --noEmit` → PASS, sin errores.
- [ ] **Step 7: Verificar en dispositivo** (Android con Expo Go: `npx expo start`, escanear el QR). Lo comprueba una persona: deslizar al menos 30 videos seguidos sin pantallas negras ni tirones apreciables; el siguiente video arranca casi al instante (precargado); al pasar a segundo plano el sonido se corta; en la consola de Metro aparece el resumen de tiempo hasta primer fotograma. Anotar la mediana y el p90 en la descripción del commit siguiente.
- [ ] **Step 8: Commit**

```bash
git add mobile
git commit -m "feat(mobile): vertical trailer feed with preloading and view tracking"
```

---

### Task 7: Overlay, filtros, ficha ampliada y README

**Files:**
- Create: `mobile/src/format.ts`, `mobile/src/components/GameOverlay.tsx`, `mobile/src/components/FilterBar.tsx`, `mobile/src/components/EmptyState.tsx`, `mobile/src/components/ErrorState.tsx`, `mobile/app/game/[appid].tsx`
- Modify: `mobile/src/copy.ts`, `mobile/src/components/TrailerItem.tsx`, `mobile/app/index.tsx`, `README.md`
- Test: `mobile/test/format.test.ts`, `mobile/test/GameOverlay.test.tsx`, `mobile/test/FilterBar.test.tsx`, `mobile/test/FeedScreen.test.tsx`

**Interfaces:**
- Consumes: todo lo anterior; `buildChips`, `filterKey` (Task 3); `useProfile().record` (Task 6).
- Produces:
  ```ts
  export function formatMoney(cents: number, currency: string, locale?: string): string   // Intl.NumberFormat, cents/100
  // GameOverlay props: { game: CatalogGame; price?: PriceEntry; currency: string; muted: boolean; onInfo(): void }
  // FilterBar props:   { chips: FeedFilter[]; selected: FeedFilter; onSelect(f: FeedFilter): void }
  // copy: free 'Free to play', comingSoon 'Coming soon', trailerUnavailable, noMatches 'No games match this filter',
  //       loadError 'Could not load games', retry 'Retry', notFound 'Game not found', reviews (n) => `${n} reviews`,
  //       chip labels { all: 'For you', sale: 'On sale', new: 'New', upcoming: 'Coming soon' }
  ```

- [ ] **Step 1: Escribir los tests que fallan**

```ts
test('formatMoney', () => {
  expect(formatMoney(1999, 'USD', 'en-US')).toBe('$19.99');
  expect(formatMoney(500, 'EUR', 'es-ES')).toMatch(/5,00\s?€/);
});
```

```tsx
test('discounted game shows final price, struck initial and badge', () => {
  render(<GameOverlay game={g} price={{ initial: 2000, final: 1000, discountPercent: 50, formatted: '$10.00' }} currency="USD" muted onInfo={jest.fn()} />);
  expect(screen.getByText('$10.00')).toBeTruthy();
  expect(screen.getByText('$20.00')).toBeTruthy();
  expect(screen.getByText('-50%')).toBeTruthy();
});
test('upcoming game shows release text and no price', () => {
  render(<GameOverlay game={{ ...g, comingSoon: true, releaseDateRaw: 'Q2 2027' }} currency="USD" muted onInfo={jest.fn()} />);
  expect(screen.getByText(/Coming soon/)).toBeTruthy();
  expect(screen.getByText(/Q2 2027/)).toBeTruthy();
});
test('free game says Free to play; genres capped at 3', () => {
  render(<GameOverlay game={{ ...g, isFree: true, genres: ['A', 'B', 'C', 'D'] }} currency="USD" muted onInfo={jest.fn()} />);
  expect(screen.getByText('Free to play')).toBeTruthy();
  expect(screen.queryByText('D')).toBeNull();
});
test('FilterBar calls onSelect with the pressed chip', () => {
  const onSelect = jest.fn();
  render(<FilterBar chips={[{ kind: 'all' }, { kind: 'genre', genre: 'RPG' }]} selected={{ kind: 'all' }} onSelect={onSelect} />);
  fireEvent.press(screen.getByText('RPG'));
  expect(onSelect).toHaveBeenCalledWith({ kind: 'genre', genre: 'RPG' });
});
test('filter with no matches shows the empty state and chips stay usable', async () => {
  renderFeedScreen({ catalog: catalogWithoutUpcoming });   // providers con fetch/store falsos
  fireEvent.press(await screen.findByText('Coming soon'));
  expect(screen.getByText('No games match this filter')).toBeTruthy();
  fireEvent.press(screen.getByText('For you'));
  expect(screen.queryByText('No games match this filter')).toBeNull();
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `formatMoney`, `GameOverlay`, `FilterBar`, `EmptyState` y `ErrorState`.**
  - **Overlay:** degradado oscuro abajo; nombre; precio (final con `formatted`, inicial tachado con `formatMoney(initial, currency)` y `-X%` solo si `discountPercent > 0`); hasta 3 géneros; fecha (`releaseDateRaw`); a la derecha, botón de sonido (icono según `muted`) y botón de info (`@expo/vector-icons`).
  - **FilterBar:** fila horizontal de chips en la parte superior, sobre el video y dentro del safe area; el chip seleccionado va resaltado; las etiquetas de los chips fijos salen de `copy`.
  - **ErrorState:** `copy.loadError` y un botón `copy.retry`.
- [ ] **Step 4: Conectar en `app/index.tsx`.**
  - Los chips salen de `buildChips(catalog.games)`.
  - Al elegir un chip `genre`, se ejecuta `record('filter', [genre])`.
  - Si `items` está vacío y los datos están listos, se muestra `EmptyState` debajo de la `FilterBar`.
  - Si hay error, se muestra `ErrorState` con `retry`.
  - El botón de info hace `router.push('/game/' + appid)`; el feed queda en pausa porque pierde el foco.
- [ ] **Step 5: Implementar `app/game/[appid].tsx`.** Busca el juego en `useCatalog()` y muestra portada (`headerImage`), nombre, precio (como en el overlay), géneros, categorías, fecha y `copy.reviews(reviewCount)` (las reseñas no se muestran en los próximos lanzamientos). Si el appid no existe, muestra `copy.notFound` con un botón para volver.
- [ ] **Step 6: Ejecutar** `npx jest` y `npx tsc --noEmit` → PASS, sin errores.
- [ ] **Step 7: Verificar en dispositivo** (Android con Expo Go, lo comprueba una persona). El overlay muestra precio y descuento en la moneda de la región; los chips filtran; tras ver varios juegos de un género hasta el final, los siguientes lotes se inclinan hacia ese género y siguen apareciendo otros; abrir la ficha pausa el video y al volver continúa. En web (`npx expo start --web`), el feed se desplaza con snap y reproduce los juegos con MP4.
- [ ] **Step 8: Actualizar `README.md`.** En "Estado", marcar el plan 2 como hecho y añadir el enlace a este plan en "Documentos". Añadir una sección "App (`mobile/`)" con los pasos para ejecutarla: `cd mobile`, `npm install`, `npx expo start`, escanear el QR con Expo Go (Android/iOS) o pulsar `w` para web; tests con `npx jest`.
- [ ] **Step 9: Commit**

```bash
git add mobile README.md
git commit -m "feat(mobile): game overlay, category filters and game details"
```
