# Ingesta de Steam (Plan 1 de 4) — Implementation Plan

> Las tareas usan casillas (`- [ ]`) para marcar el progreso.

**Goal:** Un script programado en GitHub Actions que obtiene de Steam juegos nuevos, en oferta y próximos (con tráiler, etiquetas y precios por región), y publica `catalog.json` y `prices/<cc>.json` en GitHub Pages, guardando historial de precios.

**Architecture:** Paquete Node + TypeScript en `ingest/`. Lógica pura y testeable (descubrimiento, normalización, filtros, precios, historial) separada de la E/S (HTTP con limitador, sistema de archivos). Una rama `data` del repo guarda el estado (caché e historial) y los archivos públicos; GitHub Pages sirve esa rama.

**Tech Stack:** Node.js 22 LTS, TypeScript, `tsx` (ejecución), Vitest (tests), GitHub Actions, GitHub Pages. Sin dependencias de runtime (se usa `fetch` nativo).

**Spec:** `docs/specs/2026-12-01-gamefeed-design.md` (secciones 5, 7.1, 7.2 y "Regiones y monedas").

**Planes siguientes (se escriben al terminar este):** 2 — App: feed, filtros y personalización · 3 — App: carrito, usuarios, región, idioma y "Llevar a Steam" · 4 — Notificaciones y distribución.

## Global Constraints

- Coste 0: nada que requiera tarjeta. El repositorio `JADM03/A` debe ser **público** (Actions ilimitado y Pages gratis lo exigen).
- Solo endpoints **públicos** de la tienda de Steam, sin clave, sin cookies, sin sesión de ningún usuario.
- Respetar límites de Steam: mínimo **1500 ms** entre peticiones; reintentos con espera exponencial.
- Excluir contenido adulto: `content_descriptors.ids` contiene **3** o **4**.
- Excluir juegos sin tráiler.
- Filtro de calidad: mínimo **10 reseñas** (`MIN_REVIEWS`) para lanzados y en oferta; juegos lanzados hace ≤ **30 días** sin reseñas entran marcados como `new-unreviewed` (cuota del feed). Próximos lanzamientos exentos.
- Catálogo: máximo **1500** juegos; si salen menos de **100**, no se publica nada (se conserva lo anterior).
- Regiones (cc de Steam): `us, gb, es, mx, br, ar, cl, co, pe, ca, au, jp, pl`. Catálogo base con `cc=us`, `l=english`.
- Si fallan los precios de una región, se conserva su archivo anterior (preferir viejo a vacío).
- Git en esta máquina: `C:\Program Files\Git\cmd\git.exe` (no está en PATH). Todo se sube a `https://github.com/JADM03/A.git`.

## Review Focus

1. **Steam responde 429/5xx o HTML a mitad de ejecución** → reintenta; si una región falla del todo, se publica su archivo anterior, nunca uno vacío. (Test en Task 6.)
2. **Steam cambia su HTML de búsqueda y el parser devuelve 0 juegos** → la ejecución falla sin sobrescribir el catálogo publicado. (Test en Task 6.)
3. **Juego retirado de la tienda** (`success: false`) → desaparece del catálogo sin romper nada y no se vuelve a pedir hasta que caduque la caché. (Tests en Tasks 3 y 6.)
4. **Juegos gratis** (`price_overview` ausente, `data: []` en la consulta de precios) → siguen en el catálogo con `isFree: true` y sin entrada de precio. (Test en Task 4.)
5. **Tráiler solo en HLS/DASH, sin MP4** → se acepta si hay HLS; si no hay ni HLS ni MP4, se excluye. (Test en Task 3.)

---

## Estructura de archivos

```
shared/catalog.ts            Tipos públicos del catálogo (los usará también la app)
ingest/package.json, tsconfig.json, vitest.config.ts
ingest/src/config.ts         Constantes (regiones, umbrales, límites)
ingest/src/http.ts           Cliente HTTP con limitador y reintentos
ingest/src/steam/search.ts   Descubrimiento de appids por grupo
ingest/src/steam/details.ts  appdetails → SteamAppData; normalización a GameDetails
ingest/src/filters.ts        Adulto, calidad
ingest/src/steam/prices.ts   Precios por región en lotes; fin de ofertas
ingest/src/history.ts        Historial de precios
ingest/src/build.ts          Orquestación runIngest (sin E/S de disco)
ingest/src/store.ts          Lectura de estado / escritura de salidas
ingest/src/main.ts           CLI
ingest/test/*.test.ts
.github/workflows/ingest.yml
```

Rama `data` (generada por el workflow):
```
.nojekyll
public/catalog.json
public/prices/<cc>.json
state/details-cache.json
state/history/<cc>.json
```
URL pública: `https://jadm03.github.io/A/public/catalog.json`.

---

### Task 1: Paquete base y cliente HTTP con limitador

**Files:**
- Create: `ingest/package.json`, `ingest/tsconfig.json`, `ingest/vitest.config.ts`, `.gitignore`, `shared/catalog.ts`, `ingest/src/config.ts`, `ingest/src/http.ts`
- Test: `ingest/test/http.test.ts`

**Interfaces:**
- Produces:
  - `shared/catalog.ts`:
    ```ts
    export type GameGroup = 'new' | 'sale' | 'upcoming';
    export type Quality = 'ok' | 'new-unreviewed';
    export interface Trailer { hls?: string; mp4?: string; thumbnail: string }
    export interface CatalogGame {
      appid: number; name: string; headerImage: string;
      genres: string[]; categories: string[];
      releaseDate: string | null;   // ISO yyyy-mm-dd o null
      releaseDateRaw: string; comingSoon: boolean;
      reviewCount: number; isFree: boolean;
      groups: GameGroup[]; quality: Quality; trailer: Trailer;
    }
    export interface Catalog { version: 1; generatedAt: string; games: CatalogGame[] }
    export interface PriceEntry { initial: number; final: number; discountPercent: number; formatted: string; saleEndsAt?: string }
    export interface RegionPrices { version: 1; region: string; currency: string; generatedAt: string; prices: Record<string, PriceEntry> }
    ```
  - `config.ts`: `export const CONFIG` con `regions: string[]`, `baseCc: 'us'`, `lang: 'english'`, `pool: { new: 700, sale: 600, upcoming: 300 }`, `maxCatalog: 1500`, `minCatalog: 100`, `minReviews: 10`, `newUnreviewedMaxAgeDays: 30`, `detailsTtlDays: 7`, `priceBatch: 50`, `adultDescriptorIds: [3, 4]`, `http: { minIntervalMs: 1500, maxRetries: 4, baseBackoffMs: 5000 }`. Tipo exportado `IngestConfig = typeof CONFIG` (con `regions`/`pool` sobrescribibles para tests y `--limit`).
  - `http.ts`:
    ```ts
    export interface HttpClient { getJson<T>(url: string): Promise<T>; getText(url: string): Promise<string> }
    export interface HttpOptions { minIntervalMs: number; maxRetries: number; baseBackoffMs: number;
      fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void>; now?: () => number }
    export class HttpError extends Error { constructor(public status: number, public url: string) }
    export function createHttpClient(opts: HttpOptions): HttpClient
    ```

- [ ] **Step 1: Instalar Node.js 22 LTS** (pedir permiso al usuario antes)

Run: `winget install --id OpenJS.NodeJS.LTS -e --source winget`
Luego, en una terminal nueva: `node --version` → `v22.x` o superior.

- [ ] **Step 2: Crear el paquete**

`ingest/package.json` con `"type": "module"`, scripts `"test": "vitest run"`, `"ingest": "tsx src/main.ts"`, devDependencies `typescript`, `tsx`, `vitest`, `@types/node`. `tsconfig.json`: `strict: true`, `module`/`moduleResolution: "NodeNext"`, `target: "ES2022"`, `include: ["src", "test", "../shared"]`. `.gitignore` raíz: `node_modules/`, `ingest/out/`, `data/`.
Run: `cd ingest; npm install`

- [ ] **Step 3: Escribir los tests que fallan** en `ingest/test/http.test.ts` con `fetchImpl`, `sleep` y `now` falsos:

```ts
it('espacia peticiones al menos minIntervalMs', async () => {
  // 3 llamadas seguidas con now() congelado → sleep llamado con 1500 antes de la 2.ª y la 3.ª
  expect(sleeps).toEqual([1500, 1500]);
});
it('reintenta en 429 y devuelve el JSON al tercer intento', async () => {
  // respuestas: 429, 503, 200 {"ok":true}
  expect(await http.getJson(url)).toEqual({ ok: true });
  expect(fetchCalls).toBe(3);
});
it('respeta Retry-After (segundos) en 429', async () => {
  // 429 con header Retry-After: 20 → algún sleep === 20000
});
it('usa espera exponencial baseBackoffMs * 2^intento', async () => {
  // 503, 503, 200 → sleeps de backoff [5000, 10000]
});
it('lanza HttpError tras maxRetries', async () => {
  // siempre 503 → rejects HttpError con status 503; fetchCalls === 5
});
it('no reintenta en 404', async () => {
  // 404 → rejects HttpError status 404; fetchCalls === 1
});
```

- [ ] **Step 4: Ejecutar y comprobar que fallan**

Run: `cd ingest; npx vitest run test/http.test.ts` → FAIL (módulo no existe).

- [ ] **Step 5: Implementar `createHttpClient`, `shared/catalog.ts` y `config.ts`**

Reintenta en 429 y ≥ 500 y en errores de red; no reintenta en otros 4xx. `User-Agent` genérico (`GameFeedIngest/1.0`), sin datos personales.

- [ ] **Step 6: Ejecutar y comprobar que pasan** — `npx vitest run test/http.test.ts` → PASS.

- [ ] **Step 7: Commit**

```powershell
& 'C:\Program Files\Git\cmd\git.exe' add .gitignore shared ingest
& 'C:\Program Files\Git\cmd\git.exe' commit -m "feat(ingest): package scaffold and throttled HTTP client"
```

---

### Task 2: Descubrimiento de juegos por grupo

**Files:**
- Create: `ingest/src/steam/search.ts`
- Test: `ingest/test/search.test.ts`

**Interfaces:**
- Consumes: `HttpClient`, `GameGroup`, `CONFIG`.
- Produces:
  ```ts
  export function searchUrl(group: GameGroup, start: number, count: number): string
  export function parseSearchAppIds(resultsHtml: string): number[]
  export async function discoverAppIds(http: HttpClient, group: GameGroup, limit: number): Promise<number[]>
  ```

URLs (base `https://store.steampowered.com/search/results/?infinite=1&category1=998&cc=us&l=english&start={start}&count={count}`):
- `new`: `&sort_by=Released_DESC`
- `sale`: `&specials=1`
- `upcoming`: `&filter=comingsoon`

Respuesta: `{ success: number, results_html: string, total_count: number, start: number }`. Cada fila lleva `data-ds-appid="123"`; los packs llevan listas `"1,2,3"` y se ignoran.

- [ ] **Step 1: Tests que fallan**

```ts
it('extrae appids numéricos e ignora packs', () => {
  const html = '<a data-ds-appid="10"></a><a data-ds-appid="1,2"></a><a data-ds-appid="20"></a><a data-ds-appid="10"></a>';
  expect(parseSearchAppIds(html)).toEqual([10, 20]);
});
it('searchUrl incluye el parámetro de cada grupo', () => {
  expect(searchUrl('new', 0, 100)).toContain('sort_by=Released_DESC');
  expect(searchUrl('sale', 100, 100)).toContain('specials=1');
  expect(searchUrl('upcoming', 0, 100)).toContain('filter=comingsoon');
  expect(searchUrl('sale', 100, 100)).toContain('start=100');
});
it('pagina hasta alcanzar limit', async () => {
  // http falso: cada página devuelve 100 ids distintos → discoverAppIds(http,'new',250) devuelve 250 y pidió 3 páginas
});
it('se detiene cuando una página no trae ids', async () => {
  // página 1: 100 ids, página 2: results_html '' → devuelve 100
});
```

- [ ] **Step 2:** `npx vitest run test/search.test.ts` → FAIL.
- [ ] **Step 3: Implementar** — `count` fijo de 100 por página; deduplica manteniendo orden.
- [ ] **Step 4:** `npx vitest run test/search.test.ts` → PASS.
- [ ] **Step 5: Commit** — `feat(ingest): discover Steam app ids by group`

---

### Task 3: Detalles del juego, normalización y filtros

**Files:**
- Create: `ingest/src/steam/details.ts`, `ingest/src/filters.ts`
- Test: `ingest/test/details.test.ts`, `ingest/test/filters.test.ts`

**Interfaces:**
- Consumes: `HttpClient`, `CatalogGame`, `Trailer`, `Quality`, `GameGroup`, `CONFIG`.
- Produces:
  ```ts
  // details.ts
  export interface SteamAppData {   // subconjunto de appdetails.data
    type: string; name: string; steam_appid: number; is_free: boolean; header_image: string;
    genres?: { description: string }[]; categories?: { description: string }[];
    release_date: { coming_soon: boolean; date: string };
    recommendations?: { total: number };
    content_descriptors?: { ids: number[] | null };
    movies?: { highlight?: boolean; thumbnail: string; mp4?: Record<string, string>; hls_h264?: string }[];
  }
  export type GameDetails = Omit<CatalogGame, 'groups' | 'quality'>;
  export function detailsUrl(appid: number): string   // .../api/appdetails?appids={id}&cc=us&l=english
  export async function fetchAppDetails(http: HttpClient, appid: number): Promise<SteamAppData | null>
  export function parseSteamDate(raw: string): string | null
  export function normalizeGame(data: SteamAppData): GameDetails | null
  // filters.ts
  export function isAdult(data: SteamAppData, adultIds: number[]): boolean
  export function classifyQuality(game: GameDetails, groups: GameGroup[], now: Date, cfg: IngestConfig): Quality | null
  ```

Reglas:
- `fetchAppDetails` devuelve `null` si `success` es `false`.
- `normalizeGame` devuelve `null` si `type !== 'game'` o no hay tráiler. Tráiler = la primera película con `highlight: true` (si no, la primera); `mp4` = `mp4.max ?? mp4['480']`; `hls` = `hls_h264`; válido si tiene al menos uno de los dos.
- `reviewCount` = `recommendations?.total ?? 0`.
- `parseSteamDate`: acepta `"1 Dec, 2026"` y `"Dec 1, 2026"` → `"2026-12-01"`; cualquier otra cosa ("Coming soon", "Q1 2027") → `null`.
- `classifyQuality`: `'ok'` si `groups` contiene `upcoming`, o si `reviewCount >= minReviews`; `'new-unreviewed'` si `groups` contiene `new` y `releaseDate` está a ≤ `newUnreviewedMaxAgeDays` de `now`; si no, `null` (se descarta).

- [ ] **Step 1: Tests que fallan** (fixtures como objetos literales con la forma de arriba):

```ts
it('normaliza un juego con tráiler mp4', () => {
  expect(normalizeGame(base)).toMatchObject({ appid: 10, name: 'Foo', genres: ['Action','Indie'],
    trailer: { mp4: 'https://x/max.mp4', thumbnail: 'https://x/t.jpg' }, reviewCount: 42, releaseDate: '2026-11-20' });
});
it('acepta tráiler solo HLS', () => {
  expect(normalizeGame({ ...base, movies: [{ thumbnail: 't', hls_h264: 'https://x/m.m3u8' }] })!.trailer.hls).toBe('https://x/m.m3u8');
});
it('descarta sin tráiler o sin mp4/hls', () => {
  expect(normalizeGame({ ...base, movies: [] })).toBeNull();
  expect(normalizeGame({ ...base, movies: [{ thumbnail: 't' }] })).toBeNull();
});
it('descarta lo que no es juego', () => { expect(normalizeGame({ ...base, type: 'dlc' })).toBeNull(); });
it('fetchAppDetails devuelve null si success es false', async () => { /* http falso → {"10":{"success":false}} */ });
it('parseSteamDate', () => {
  expect(parseSteamDate('1 Dec, 2026')).toBe('2026-12-01');
  expect(parseSteamDate('Dec 1, 2026')).toBe('2026-12-01');
  expect(parseSteamDate('Coming soon')).toBeNull();
});
it('isAdult con descriptor 3 o 4', () => {
  expect(isAdult({ ...base, content_descriptors: { ids: [1, 3] } }, [3, 4])).toBe(true);
  expect(isAdult({ ...base, content_descriptors: { ids: null } }, [3, 4])).toBe(false);
});
it('classifyQuality', () => {
  const now = new Date('2026-12-01');
  expect(classifyQuality({ ...g, reviewCount: 10 }, ['sale'], now, CONFIG)).toBe('ok');
  expect(classifyQuality({ ...g, reviewCount: 0, releaseDate: '2026-11-15' }, ['new'], now, CONFIG)).toBe('new-unreviewed');
  expect(classifyQuality({ ...g, reviewCount: 0, releaseDate: '2026-09-01' }, ['new'], now, CONFIG)).toBeNull();
  expect(classifyQuality({ ...g, reviewCount: 3 }, ['sale'], now, CONFIG)).toBeNull();
  expect(classifyQuality({ ...g, reviewCount: 0 }, ['upcoming'], now, CONFIG)).toBe('ok');
});
```

- [ ] **Step 2:** `npx vitest run test/details.test.ts test/filters.test.ts` → FAIL.
- [ ] **Step 3: Implementar** según las reglas.
- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5: Commit** — `feat(ingest): normalize app details and apply content/quality filters`

---

### Task 4: Precios por región y fin de ofertas

**Files:**
- Create: `ingest/src/steam/prices.ts`
- Test: `ingest/test/prices.test.ts`

**Interfaces:**
- Consumes: `HttpClient`, `PriceEntry`, `CONFIG.priceBatch`.
- Produces:
  ```ts
  export function pricesUrl(appids: number[], cc: string): string  // .../api/appdetails?appids=a,b&cc={cc}&filters=price_overview
  export async function fetchRegionPrices(http: HttpClient, appids: number[], cc: string, batch: number):
    Promise<{ currency: string | null; prices: Record<string, PriceEntry> }>
  export async function fetchSaleEndDates(http: HttpClient, cc: string): Promise<Record<string, string>>
  ```

Respuesta de precios por appid: `{ success: true, data: { price_overview: { currency, initial, final, discount_percent, final_formatted } } }`; gratis: `data: []`; no disponible en la región: `success: false`. `fetchSaleEndDates` usa `https://store.steampowered.com/api/featuredcategories?cc={cc}&l=english` → `specials.items[].{ id, discount_expiration }` (segundos Unix) → ISO.

- [ ] **Step 1: Tests que fallan**

```ts
it('agrupa en lotes de batch', async () => { /* 120 appids, batch 50 → 3 peticiones */ });
it('mapea price_overview y la moneda', async () => {
  expect(r.currency).toBe('EUR');
  expect(r.prices['10']).toEqual({ initial: 1999, final: 999, discountPercent: 50, formatted: '9,99€' });
});
it('omite gratis (data: []) y no disponibles (success:false)', async () => {
  expect(r.prices['20']).toBeUndefined(); expect(r.prices['30']).toBeUndefined();
});
it('fetchSaleEndDates convierte discount_expiration a ISO', async () => {
  expect(ends['10']).toBe('2026-12-05T17:00:00.000Z'); // discount_expiration: 1796490000
});
```

- [ ] **Step 2:** `npx vitest run test/prices.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(ingest): fetch regional prices and sale end dates`

---

### Task 5: Historial de precios

**Files:**
- Create: `ingest/src/history.ts`
- Test: `ingest/test/history.test.ts`

**Interfaces:**
- Consumes: `PriceEntry`.
- Produces:
  ```ts
  export interface PriceHistoryEntry { lastFinal: number; lowestFinal: number; lowestAt: string; updatedAt: string }
  export type PriceHistory = Record<string, PriceHistoryEntry>;
  export function mergeHistory(prev: PriceHistory, prices: Record<string, PriceEntry>, nowIso: string): PriceHistory
  ```

- [ ] **Step 1: Tests que fallan**

```ts
it('crea entrada nueva', () => {
  expect(mergeHistory({}, { '10': p(999) }, T)['10']).toEqual({ lastFinal: 999, lowestFinal: 999, lowestAt: T, updatedAt: T });
});
it('actualiza el mínimo si baja', () => { /* prev lowest 999, ahora 499 → lowestFinal 499, lowestAt T */ });
it('mantiene el mínimo si sube', () => { /* prev lowest 499, ahora 999 → lowestFinal 499, lastFinal 999 */ });
it('conserva appids ausentes en esta ejecución', () => { /* prev tiene '20', prices no → '20' intacto */ });
```

- [ ] **Step 2–4:** `npx vitest run test/history.test.ts` FAIL → implementar → PASS.
- [ ] **Step 5: Commit** — `feat(ingest): price history merge`

---

### Task 6: Orquestación `runIngest` con caché y salvaguardas

**Files:**
- Create: `ingest/src/build.ts`
- Test: `ingest/test/build.test.ts`

**Interfaces:**
- Consumes: todo lo anterior.
- Produces:
  ```ts
  export interface CachedDetails { fetchedAt: string; data: SteamAppData | null }
  export interface IngestState {
    detailsCache: Record<string, CachedDetails>;
    history: Record<string, PriceHistory>;          // por cc
    previousPrices: Record<string, RegionPrices>;   // por cc, lo publicado antes
  }
  export interface IngestResult { catalog: Catalog; prices: Record<string, RegionPrices>; state: IngestState }
  export class CatalogTooSmallError extends Error { constructor(public count: number) }
  export async function runIngest(http: HttpClient, state: IngestState, cfg: IngestConfig, now: Date): Promise<IngestResult>
  ```

Algoritmo:
1. `discoverAppIds` para `new`, `sale`, `upcoming` con `cfg.pool`; unir guardando los grupos de cada appid; orden: intercalar grupos (new, sale, upcoming, new…) y cortar en `maxCatalog`.
2. Para cada appid: usar `detailsCache` si `fetchedAt` tiene menos de `detailsTtlDays`; si no, `fetchAppDetails` y guardar en caché (también `null`, para no repedir juegos retirados). Un `HttpError` en un juego concreto se registra y se omite ese juego.
3. Descartar `isAdult`; `normalizeGame`; `classifyQuality`; los `null` se descartan.
4. Si quedan menos de `minCatalog` → lanzar `CatalogTooSmallError` (antes de tocar precios).
5. Por región: `fetchRegionPrices` sobre los no gratuitos + `fetchSaleEndDates` (añade `saleEndsAt`). Si la región lanza error → usar `state.previousPrices[cc]` (si no hay, omitir la región) y seguir. `mergeHistory` por región.
6. Podar de `detailsCache` las entradas con más de 30 días que ya no estén en el catálogo.

- [ ] **Step 1: Tests que fallan** (http falso con tabla de URL → respuesta; `cfg` con `pool` y `minCatalog` pequeños):

```ts
it('construye catálogo con grupos y calidad', async () => {
  // appid 1 en new y sale → groups ['new','sale']
  expect(res.catalog.games.find(g => g.appid === 1)!.groups).toEqual(['new', 'sale']);
});
it('usa la caché vigente sin pedir detalles', async () => { /* cache fresca → 0 llamadas a appdetails?appids=1&cc=us&l= */ });
it('excluye adultos, sin tráiler y retirados', async () => { /* ids 2 (adulto), 3 (sin tráiler), 4 (success:false) fuera */ });
it('lanza CatalogTooSmallError si el parser no encuentra juegos', async () => {
  // results_html vacío en todas las búsquedas → rejects CatalogTooSmallError
});
it('conserva precios anteriores de una región que falla', async () => {
  // cc 'gb' siempre 503 → res.prices.gb === state.previousPrices.gb
});
it('un juego que falla no tumba la ejecución', async () => { /* appdetails de 5 → 503 siempre; resto OK */ });
```

- [ ] **Step 2:** `npx vitest run test/build.test.ts` → FAIL.
- [ ] **Step 3: Implementar** (`http` falso con `minIntervalMs: 0` en tests).
- [ ] **Step 4:** → PASS. Además `npx vitest run` (todo) → PASS.
- [ ] **Step 5: Commit** — `feat(ingest): orchestrate ingest with cache and safeguards`

---

### Task 7: Persistencia y CLI

**Files:**
- Create: `ingest/src/store.ts`, `ingest/src/main.ts`
- Test: `ingest/test/store.test.ts`

**Interfaces:**
- Consumes: `IngestState`, `IngestResult`, `runIngest`, `createHttpClient`, `CONFIG`.
- Produces:
  ```ts
  export async function readState(dataDir: string, regions: string[]): Promise<IngestState>   // vacío si no existe nada
  export async function writeOutputs(dataDir: string, result: IngestResult): Promise<void>
  ```
  CLI: `npx tsx src/main.ts --data <dir> [--limit N]`. `--limit N` fija `pool` a N por grupo, `minCatalog` a 1 y `regions` a `['us','es']` (prueba local rápida).

Rutas dentro de `dataDir`: ver "Rama data" arriba. JSON con `JSON.stringify(x)` (sin indentar) en `public/`; indentado en `state/`. Escribe también `.nojekyll`.

- [ ] **Step 1: Tests que fallan** (directorio temporal con `fs.mkdtemp`):

```ts
it('readState devuelve estado vacío si no hay nada', async () => {
  expect(await readState(tmp, ['us'])).toEqual({ detailsCache: {}, history: {}, previousPrices: {} });
});
it('writeOutputs + readState hacen ida y vuelta', async () => {
  await writeOutputs(tmp, result);
  expect(JSON.parse(await readFile(join(tmp, 'public/catalog.json'), 'utf8'))).toEqual(result.catalog);
  expect(await readState(tmp, ['us'])).toEqual({ ...result.state, previousPrices: result.prices });
  expect(existsSync(join(tmp, '.nojekyll'))).toBe(true);
});
```

- [ ] **Step 2–4:** `npx vitest run test/store.test.ts` FAIL → implementar → PASS.
- [ ] **Step 5: Implementar `main.ts`** — en `CatalogTooSmallError` imprime el motivo y sale con código 1 **sin escribir nada**.
- [ ] **Step 6: Prueba real contra Steam**

Run: `cd ingest; npx tsx src/main.ts --data ../data --limit 20`
Expected: termina sin error; `data/public/catalog.json` con algunos juegos (cada uno con `trailer`), `data/public/prices/us.json` y `es.json` con `currency` `USD` y `EUR`. Abrir una URL de `trailer` en el navegador y comprobar que reproduce.

- [ ] **Step 7: Commit** — `feat(ingest): state persistence and CLI` (la carpeta `data/` está en `.gitignore`).

---

### Task 8: Workflow programado, rama `data` y GitHub Pages

**Files:**
- Create: `.github/workflows/ingest.yml`
- Modify: `README.md` (crear si no existe: qué es el proyecto y la URL del catálogo)

**Interfaces:**
- Consumes: CLI de Task 7.
- Produces: `https://jadm03.github.io/A/public/catalog.json` y `.../public/prices/<cc>.json`, actualizados cada 6 h.

Workflow:
- `on: schedule: - cron: '17 */6 * * *'` + `workflow_dispatch`.
- `permissions: contents: write, actions: write`; `timeout-minutes: 120`; `concurrency: ingest` (no solapar ejecuciones).
- Pasos: checkout `main`; checkout rama `data` en `./data`; `actions/setup-node` (22, caché npm de `ingest/package-lock.json`); `npm ci` en `ingest`; `npx tsx src/main.ts --data ../data`; si hay cambios en `data`, commit (`chore(data): ingest <fecha UTC>`, autor `github-actions[bot]`) y push a `data`.
- **Keepalive** (último paso, siempre): `gh api -X PUT repos/${{ github.repository }}/actions/workflows/ingest.yml/enable` con `GH_TOKEN: ${{ github.token }}`, para que GitHub no desactive el cron tras 60 días sin actividad.

- [ ] **Step 1: Crear la rama `data` vacía y subirla**

```powershell
& 'C:\Program Files\Git\cmd\git.exe' switch --orphan data
& 'C:\Program Files\Git\cmd\git.exe' commit --allow-empty -m "chore(data): init data branch"
& 'C:\Program Files\Git\cmd\git.exe' push -u origin data
& 'C:\Program Files\Git\cmd\git.exe' switch main
```

- [ ] **Step 2: Escribir `ingest.yml` y el README; commit y push a `main`** — `ci: scheduled Steam ingest`.

- [ ] **Step 3: Configuración en GitHub (la hace el usuario en el navegador)**
  - Settings → General: repositorio **público** (si no lo es).
  - Settings → Pages: Source "Deploy from a branch", rama `data`, carpeta `/ (root)`.

- [ ] **Step 4: Ejecutar a mano y verificar**

Run: `gh workflow run ingest.yml` o botón "Run workflow" en la pestaña Actions.
Expected: la ejecución termina en verde (la primera puede tardar ~50 min por la caché vacía); la rama `data` tiene un commit nuevo; `https://jadm03.github.io/A/public/catalog.json` devuelve JSON con entre 100 y 1500 juegos y `.../public/prices/es.json` con `"currency":"EUR"`.

- [ ] **Step 5: Verificar la segunda ejecución** (lanzarla a mano otra vez): debe tardar mucho menos (caché de detalles) y no cambiar el número de juegos drásticamente.
