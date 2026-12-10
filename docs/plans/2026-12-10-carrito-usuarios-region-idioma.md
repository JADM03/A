# Carrito, usuarios, región, idioma y "Llevar a Steam" (Plan 3 de 4) — Implementation Plan

> Las tareas usan casillas (`- [ ]`) para marcar el progreso.

**Goal:** Que el usuario pueda guardar juegos en un carrito propio (offline y sincronizado con su cuenta), llevarlos a Steam con un recorrido guiado, elegir región e idioma (EN/ES) y, si quiere, registrarse con correo para conservar todo entre dispositivos.

**Architecture:** Igual que en el plan 2: la lógica es pura y se prueba sin Firebase ni React. Esa lógica es el reductor del carrito, la fusión local/remota, el recorrido guiado, los textos y el detector de doble toque. Firebase queda detrás de dos interfaces pequeñas: `AuthService` para la cuenta y `CartRemote` para la nube. Sus adaptadores reales son finos y los tests usan versiones falsas. El carrito es *local-first*: la UI siempre lee del almacenamiento local, y la nube es una copia que se fusiona cuando hay conexión y cuenta. Los ajustes (región e idioma) viven en un `SettingsProvider` que alimenta al resto de la app.

**Tech Stack:** Lo del plan 2 más `firebase` (SDK de JavaScript; Auth y Firestore), `react-native-webview` y `expo-web-browser`, todo instalado con `npx expo install`.

**Spec:** `docs/specs/2026-12-01-gamefeed-design.md` (secciones 4, 7.2 "Regiones y monedas", 7.3 interacciones, 7.6, 7.8, 7.9, 7.10). Parte del código del plan 2 (`mobile/`).

**Plan siguiente:** 4 — notificaciones (Expo Push, Android), inicio de sesión con Google, distribución (APK, web con hls.js) y métricas.

## Global Constraints

- Coste 0: Firebase en plan **Spark** (sin tarjeta). Solo se usan Auth (anónimo y correo/contraseña) y Firestore. El feed sigue **sin leer de Firestore**: solo se leen y escriben el carrito y los ajustes del propio usuario.
- **SDK de JavaScript de Firebase** (no `@react-native-firebase`), para que funcione en Expo Go y en web.
- La app arranca **directo en el feed con cuenta anónima**. Sin conexión funciona igual con el carrito local. El registro es **opcional**, con correo y contraseña, y **vincula** la cuenta anónima (`linkWithCredential`) para no perder el carrito. El inicio de sesión con Google queda para el plan 4 (necesita una compilación propia; no funciona en Expo Go).
- **"Llevar a Steam":** navegador embebido (`react-native-webview`) con barra propia "Juego X de N · Siguiente". La app **no lee, guarda ni envía cookies o sesión de Steam, no inyecta código** (prohibido `injectedJavaScript*`, `onMessage` y `postMessage`) y no pulsa botones por el usuario; solo navega entre URLs públicas de la tienda. En web abre cada juego en una pestaña nueva, con la misma barra en la app.
- Cada elemento del carrito guarda el **precio en el momento de añadirlo** (`final`, `currency`, `formatted`, o `null` si es gratis o próximo).
- **Región:** lista cerrada de `shared/regions.ts`. Por defecto se usa la detectada (zona horaria, luego idioma), y se puede cambiar en ajustes. Se guarda en local y, si hay cuenta, también en Firestore (`users/{uid}`), porque el plan 4 la necesita para los avisos.
- **Idioma:** inglés y español. Por defecto, el del dispositivo (`es*` → español; el resto, inglés). Se puede cambiar en ajustes. Todos los textos propios de la app salen de un único diccionario tipado; los textos de Steam (nombres, géneros, fechas) siguen en inglés.
- Firestore: `users/{uid}` (ajustes) y `users/{uid}/cart/{appid}` (elementos). Las reglas de seguridad (`firebase/firestore.rules`, en el repo) solo permiten a cada usuario leer y escribir lo suyo.
- La configuración web de Firebase (apiKey, projectId…) no es secreta y va en el repo; la protección la dan las reglas.
- TypeScript `strict`; tests con Jest. Node en esta máquina: en Bash, `export PATH="/c/Program Files/nodejs:$PATH"`.

## Review Focus

1. **Carrito editado sin conexión y luego sincronizado** → lo añadido y lo quitado offline acaban igual en la nube. Un juego quitado en un dispositivo no "resucita" desde otro; gana el cambio más reciente por juego. (Test en Task 4.)
2. **Registro con un correo que ya tiene cuenta** → mensaje claro y opción de iniciar sesión. Al iniciar sesión, el carrito anónimo del dispositivo se fusiona con el de la cuenta sin perder nada. (Tests en Tasks 4 y 7.)
3. **Doble toque frente a toque simple** → el doble toque añade al carrito (con animación) y **no** cambia el sonido; un toque simple solo cambia el sonido. (Test en Task 5.)
4. **Recorrido guiado con un juego que ya no está a la venta o con una página que intenta salir de Steam** → el recorrido sigue ("Siguiente" funciona). Los enlaces fuera de los dominios de Steam se abren fuera de la app o se bloquean, nunca dentro del navegador embebido. (Tests en Task 6.)
5. **Cambio de región con juegos en el carrito** → el carrito muestra los precios actuales en la moneda nueva. El "precio al añadir" solo se compara si la moneda coincide; si no, no se muestra ninguna comparación falsa. El total solo suma juegos con precio en la región. (Test en Task 6.)

---

## Estructura de archivos

```
firebase/firestore.rules                 Reglas de seguridad (se pegan en la consola)
docs/firebase-setup.md                   Pasos para crear el proyecto Firebase (en español)
mobile/src/firebase/config.ts            Configuración web del proyecto (pública)
mobile/src/firebase/app.ts               Inicialización: app, auth (persistencia RN), firestore
mobile/src/auth/authService.ts           Interfaz AuthService + adaptador Firebase
mobile/src/auth/AuthProvider.tsx         Sesión anónima automática, registro, login, logout
mobile/src/i18n/strings.ts               Diccionarios en / es (tipados)
mobile/src/settings/settings.ts          Settings, detección, validación, persistencia
mobile/src/settings/SettingsProvider.tsx Región + idioma; useCopy()
mobile/src/cart/cart.ts                  CartItem, reductor, total, fusión con tombstones
mobile/src/cart/cartStore.ts             Persistencia local del carrito
mobile/src/cart/cartRemote.ts            Interfaz CartRemote + adaptador Firestore (incl. ajustes)
mobile/src/cart/cartSync.ts              Motor de sincronización (puro con deps inyectadas)
mobile/src/cart/CartProvider.tsx         Estado del carrito, persistencia, sync, señal 'cart'
mobile/src/store/storeCartProvider.ts    Interfaz StoreCartProvider + implementación Steam guiada
mobile/src/store/handoff.ts              Máquina del recorrido guiado
mobile/src/feed/tap.ts                   Detector de toque simple / doble
mobile/src/components/CartButton.tsx, HeaderActions.tsx, CartBurst.tsx
mobile/app/cart.tsx                      Pantalla del carrito
mobile/app/steam.tsx                     Recorrido "Llevar a Steam" (?appids=1,2,3)
mobile/app/settings.tsx                  Ajustes: región, idioma, cuenta
```

---

### Task 1: Proyecto Firebase, cuenta anónima y reglas

**Files:**
- Create: `docs/firebase-setup.md`, `firebase/firestore.rules`, `mobile/src/firebase/config.ts`, `mobile/src/firebase/app.ts`, `mobile/src/auth/authService.ts`, `mobile/src/auth/AuthProvider.tsx`
- Modify: `mobile/app/_layout.tsx`, `mobile/package.json` (`npx expo install firebase`)
- Test: `mobile/test/AuthProvider.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export interface AuthUser { uid: string; email: string | null; anonymous: boolean }
  export type AuthErrorCode = 'email-in-use' | 'invalid-email' | 'weak-password' | 'wrong-credentials' | 'network' | 'unknown';
  export class AuthError extends Error { constructor(public code: AuthErrorCode) }
  export interface AuthService {
    onChange(cb: (user: AuthUser | null) => void): () => void;
    signInAnonymously(): Promise<void>;
    linkEmail(email: string, password: string): Promise<void>;   // vincula la cuenta anónima actual
    signInEmail(email: string, password: string): Promise<void>;
    signOut(): Promise<void>;                                     // después se vuelve a anónima
    sendPasswordReset(email: string): Promise<void>;
  }
  export function firebaseAuthService(): AuthService               // adaptador real
  export type AuthState = { status: 'starting' } | { status: 'offline' } | { status: 'ready'; user: AuthUser };
  // AuthProvider props: { service?: AuthService; children }. useAuth(): AuthState & {
  //   register(email, password): Promise<void>; signIn(email, password): Promise<void>;
  //   signOut(): Promise<void>; resetPassword(email): Promise<void>; retry(): void }
  ```

- [ ] **Step 1: Escribir `docs/firebase-setup.md`** (en español, paso a paso para la persona):
  1. Crear el proyecto en console.firebase.google.com, plan Spark y sin Analytics.
  2. Añadir una app **Web** y copiar el objeto de configuración.
  3. En Authentication, activar los proveedores **Anónimo** y **Correo/contraseña**.
  4. En Firestore Database, crear la base en modo producción, en una región europea (`eur3` o `europe-west`).
  5. En Firestore → Reglas, pegar el contenido de `firebase/firestore.rules` y publicar.
  6. Pegar la configuración en `mobile/src/firebase/config.ts`.

  Incluir una nota: la `apiKey` web no es secreta; la seguridad la dan las reglas.
- [ ] **Step 2: Escribir `firebase/firestore.rules`.** Solo `users/{uid}` y `users/{uid}/cart/{appid}`, con lectura y escritura únicamente si `request.auth.uid == uid`. Validación básica de tipos al escribir:
  - en el carrito: `appid` número igual al id del documento, `updatedAt` número y `deleted` booleano;
  - en `users/{uid}`: `region` string de 2 letras y `language` igual a `'en'` o `'es'`.
- [ ] **Step 3: Instalar `firebase` e inicializar en `mobile/src/firebase/app.ts`.** `initializeApp(config)`. En nativo, `initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })`; en web, `getAuth(app)`. `getFirestore(app)`. Si Metro no resuelve la entrada React Native de `firebase/auth`, aplicar el ajuste de `metro.config.js` que indique la documentación de Expo para Firebase y anotarlo en el informe. `config.ts` exporta `firebaseConfig` y `isFirebaseConfigured` (false mientras tenga valores de ejemplo). Con `isFirebaseConfigured === false`, la app funciona sin nube (estado `offline` permanente).
- [ ] **Step 4: Escribir los tests que fallan** (`fakeAuthService()` en `test/helpers.ts`, con usuarios en memoria, `onChange` síncrono y errores inyectables):

```tsx
test('starts an anonymous session automatically', async () => {
  const svc = fakeAuthService();
  const { result } = await renderHook(() => useAuth(), { wrapper: authWrapper(svc) });
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.status === 'ready' && result.current.user.anonymous).toBe(true);
});
test('offline at start: status offline, retry signs in later', async () => {
  const svc = fakeAuthService({ failAnonymous: 'network' });
  const { result } = await renderHook(() => useAuth(), { wrapper: authWrapper(svc) });
  await waitFor(() => expect(result.current.status).toBe('offline'));
  svc.failAnonymous = null;
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe('ready'));
});
test('register links the anonymous account (same uid)', async () => {
  const svc = fakeAuthService();
  const { result } = await renderHook(() => useAuth(), { wrapper: authWrapper(svc) });
  await waitFor(() => expect(result.current.status).toBe('ready'));
  const uid = result.current.status === 'ready' ? result.current.user.uid : '';
  await act(() => result.current.register('a@b.co', 'secret1'));
  expect(result.current).toMatchObject({ status: 'ready', user: { uid, email: 'a@b.co', anonymous: false } });
});
test('register with an email in use rejects with email-in-use', async () => {
  const svc = fakeAuthService({ existing: { 'a@b.co': 'secret1' } });
  const { result } = await renderHook(() => useAuth(), { wrapper: authWrapper(svc) });
  await waitFor(() => expect(result.current.status).toBe('ready'));
  await expect(result.current.register('a@b.co', 'x12345')).rejects.toMatchObject({ code: 'email-in-use' });
});
test('sign out returns to a new anonymous session', async () => { /* uid changes, anonymous true */ });
```

- [ ] **Step 5: Ejecutar** `npx jest test/AuthProvider.test.tsx` → FAIL.
- [ ] **Step 6: Implementar `authService.ts` y `AuthProvider`.**
  - **Adaptador:** traduce los códigos de Firebase (`auth/email-already-in-use`, `auth/credential-already-in-use` → `email-in-use`; `auth/invalid-email`; `auth/weak-password`; `auth/wrong-password`, `auth/invalid-credential`, `auth/user-not-found` → `wrong-credentials`; `auth/network-request-failed` → `network`).
  - **Proveedor:** al montar, se suscribe a `onChange`. Si no hay usuario, llama a `signInAnonymously`; si falla por red, pasa a `offline`. Reintenta en `retry()` y cuando la app vuelve a primer plano (`useAppActive`). `signOut` vuelve a iniciar sesión anónima.
- [ ] **Step 7: Montar `AuthProvider`** en `app/_layout.tsx` (el más externo).
- [ ] **Step 8: Ejecutar** `npx jest` y `npx tsc --noEmit` → todo en verde.
- [ ] **Step 9: Commit**

```bash
git add docs/firebase-setup.md firebase mobile
git commit -m "feat(mobile): firebase setup with automatic anonymous session"
```

---

### Task 2: Idioma EN/ES y ajustes de región

**Files:**
- Create: `mobile/src/i18n/strings.ts`, `mobile/src/settings/settings.ts`, `mobile/src/settings/SettingsProvider.tsx`
- Modify: todas las pantallas y componentes que importan `copy` (`app/index.tsx`, `app/game/[appid].tsx`, `src/components/*`), `src/data/CatalogDataProvider.tsx` (la región llega por prop desde Settings), `app/_layout.tsx`; borrar `src/copy.ts`
- Test: `mobile/test/strings.test.ts`, `mobile/test/settings.test.ts`, `mobile/test/SettingsProvider.test.tsx`; actualizar los tests que leían `copy`

**Interfaces:**
- Consumes: `detectRegion`, `RegionCode`, `SUPPORTED_REGIONS`.
- Produces:
  ```ts
  export type Language = 'en' | 'es';
  export const en = { /* todas las claves actuales de copy + las nuevas de este plan */ };
  export type Strings = typeof en;
  export const es: Strings = { /* misma forma, en español */ };
  export function stringsFor(lang: Language): Strings
  export function detectLanguage(languageCode: string | null | undefined): Language   // 'es*' → 'es', resto 'en'
  export interface Settings { version: 1; region: RegionCode; language: Language; regionChosen: boolean }
  export function defaultSettings(env: { timeZone?: string | null; regionCode?: string | null; languageCode?: string | null }): Settings
  export function loadSettings(store: KeyValueStore, fallback: Settings): Promise<Settings>   // clave 'settings:v1'; inválido → fallback
  export function saveSettings(store: KeyValueStore, s: Settings): Promise<void>
  // SettingsProvider props: { store?: KeyValueStore; initial?: Settings; children }
  // useSettings(): { settings: Settings; setRegion(r: RegionCode): void; setLanguage(l: Language): void }
  // useCopy(): Strings
  export const REGION_INFO: Record<RegionCode, { name: { en: string; es: string }; currency: string }>  // en settings.ts
  ```
  `regionChosen` indica que el usuario eligió la región a mano. Mientras sea `false`, la región se recalcula en cada arranque con la detección.

- [ ] **Step 1: Escribir los tests que fallan**

```ts
test('es has exactly the same keys as en', () => {
  const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => typeof v === 'object' ? keys(v).map((s) => `${k}.${s}`) : [k]);
  expect(keys(es).sort()).toEqual(keys(en).sort());
});
test('detectLanguage', () => {
  expect(detectLanguage('es')).toBe('es'); expect(detectLanguage('ES')).toBe('es');
  expect(detectLanguage('en')).toBe('en'); expect(detectLanguage('fr')).toBe('en'); expect(detectLanguage(null)).toBe('en');
});
test('defaultSettings uses detection', () => {
  expect(defaultSettings({ timeZone: 'Europe/Madrid', regionCode: 'US', languageCode: 'en' }))
    .toEqual({ version: 1, region: 'es', language: 'en', regionChosen: false });
});
test('loadSettings: invalid region or language falls back', async () => {
  const fb = defaultSettings({});
  expect(await loadSettings(memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'zz', language: 'en', regionChosen: true }) }), fb)).toEqual(fb);
});
test('a detected (not chosen) region follows the device on next start', async () => {
  const store = memoryStore({ 'settings:v1': JSON.stringify({ version: 1, region: 'us', language: 'en', regionChosen: false }) });
  expect((await loadSettings(store, defaultSettings({ timeZone: 'Europe/Madrid' }))).region).toBe('es');
});
```

```tsx
test('setRegion persists, marks it chosen and changes catalog prices region', async () => { /* render SettingsProvider + CatalogDataProvider con fakeFetch; setRegion('mx') → se pide prices/mx.json y currency MXN; store guarda regionChosen true */ });
test('setLanguage switches useCopy()', async () => { /* useCopy().retry 'Retry' → 'Reintentar' */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `strings.ts`.** Mover todas las claves de `copy.ts` a `en` y traducirlas en `es`: `chips.all` 'Para ti', `sale` 'Ofertas', `new` 'Nuevos', `upcoming` 'Próximamente', `retry` 'Reintentar', `free` 'Gratis', `comingSoon` 'Próximamente', `trailerUnavailable` 'Tráiler no disponible', y el resto con traducción natural. `reviews(n)` es función en ambos idiomas.
- [ ] **Step 4: Implementar `settings.ts`** (incluido `REGION_INFO` con nombre en/es y moneda real de cada región: us USD, gb GBP, es EUR, mx MXN, br BRL, ar USD, cl CLP, co COP, pe PEN, ca CAD, au AUD, jp JPY, pl PLN) **y `SettingsProvider`.** El proveedor lee `getCalendars()`/`getLocales()`, carga y guarda los ajustes y expone `useCopy()`. `CatalogDataProvider` recibe la región de `useSettings()`; ya no la detecta él mismo.
- [ ] **Step 5: Sustituir `copy` por `useCopy()`** en todos los componentes y pantallas. En los tests existentes, renderizar dentro de `SettingsProvider` con `initial` en inglés, o importar `en` para las expectativas. Borrar `src/copy.ts`.
- [ ] **Step 6: Ejecutar** `npx jest` y `npx tsc --noEmit` → todo en verde.
- [ ] **Step 7: Commit**

```bash
git add mobile
git commit -m "feat(mobile): english/spanish strings and persisted region/language settings"
```

---

### Task 3: Núcleo del carrito (local)

**Files:**
- Create: `mobile/src/cart/cart.ts`, `mobile/src/cart/cartStore.ts`, `mobile/src/cart/CartProvider.tsx`
- Modify: `mobile/app/_layout.tsx`
- Test: `mobile/test/cart.test.ts`, `mobile/test/CartProvider.test.tsx`

**Interfaces:**
- Consumes: `CatalogGame`, `RegionPrices`, `PriceEntry`; `KeyValueStore`; `useProfile().record`.
- Produces:
  ```ts
  export interface PriceAtAdd { final: number; currency: string; formatted: string }
  export interface CartItem {
    appid: number; name: string; headerImage: string;
    addedAt: number; priceAtAdd: PriceAtAdd | null;
    carriedAt: number | null;            // marcado al pasar por él en "Llevar a Steam"
    updatedAt: number; deleted: boolean; // tombstone: los borrados se guardan con deleted=true
  }
  export type CartState = Record<string, CartItem>;   // clave = String(appid)
  export type CartAction =
    | { type: 'add'; game: CatalogGame; price: PriceEntry | undefined; currency: string; now: number }
    | { type: 'remove'; appid: number; now: number }
    | { type: 'markCarried'; appid: number; now: number }
    | { type: 'replace'; state: CartState };
  export function cartReducer(s: CartState, a: CartAction): CartState
  export function visibleItems(s: CartState): CartItem[]          // no borrados, más recientes primero
  export function cartCount(s: CartState): number
  export interface CartTotal { amount: number; currency: string; counted: number; excluded: number }
  export function estimateTotal(items: CartItem[], prices: RegionPrices): CartTotal   // suma final actual de los que tienen precio en la región
  export function loadCart(store: KeyValueStore): Promise<CartState>    // clave 'cart:v1'; inválido → {}
  export function saveCart(store: KeyValueStore, s: CartState): Promise<void>
  // CartProvider props: { store?: KeyValueStore; now?: () => number; children }
  // useCart(): { items: CartItem[]; count: number; has(appid): boolean;
  //   add(game, price, currency): void; remove(appid): void; toggle(game, price, currency): void;
  //   markCarried(appid): void; state: CartState; replace(state): void }
  ```
  Reglas: `add` de un juego ya presente y no borrado no cambia nada (conserva su `priceAtAdd`). `add` de un juego borrado lo revive con precio y fecha nuevos. `remove` deja un tombstone con `deleted: true` y `updatedAt = now`. `priceAtAdd` es `null` si el juego es gratis, próximo o no tiene precio. `add` registra la señal `record('cart', game.genres)` en el perfil una sola vez por cada alta efectiva.

- [ ] **Step 1: Escribir los tests que fallan.** Añadir a `test/helpers.ts` el helper `item(appid, overrides?)`: un `CartItem` válido con `name` 'Game', `headerImage` '', `addedAt` 0, `priceAtAdd` null, `carriedAt` null, `updatedAt` 0 y `deleted` false. Lo reutilizan las Tasks 4 y 6.

```ts
test('add stores price at add time; re-adding keeps the original', () => {
  let s = cartReducer({}, { type: 'add', game: game({ appid: 1 }), price: { initial: 2000, final: 1000, discountPercent: 50, formatted: '10,00€' }, currency: 'EUR', now: 1 });
  expect(s['1']).toMatchObject({ priceAtAdd: { final: 1000, currency: 'EUR', formatted: '10,00€' }, addedAt: 1, deleted: false });
  s = cartReducer(s, { type: 'add', game: game({ appid: 1 }), price: { initial: 2000, final: 500, discountPercent: 75, formatted: '5,00€' }, currency: 'EUR', now: 2 });
  expect(s['1'].priceAtAdd?.final).toBe(1000);
});
test('free and upcoming games have no price at add', () => {
  const s = cartReducer({}, { type: 'add', game: game({ appid: 2, isFree: true }), price: undefined, currency: 'EUR', now: 1 });
  expect(s['2'].priceAtAdd).toBeNull();
});
test('remove leaves a tombstone hidden from visible items; add revives', () => {
  let s = cartReducer({}, { type: 'add', game: game({ appid: 1 }), price: undefined, currency: 'EUR', now: 1 });
  s = cartReducer(s, { type: 'remove', appid: 1, now: 5 });
  expect(s['1']).toMatchObject({ deleted: true, updatedAt: 5 });
  expect(visibleItems(s)).toEqual([]);
  s = cartReducer(s, { type: 'add', game: game({ appid: 1 }), price: undefined, currency: 'EUR', now: 9 });
  expect(s['1']).toMatchObject({ deleted: false, addedAt: 9 });
});
test('estimateTotal sums current region prices and counts exclusions', () => {
  const items = [item(1), item(2), item(3)];               // helper item(appid)
  const p = prices({ 1: { initial: 1000, final: 1000, discountPercent: 0, formatted: '' }, 2: { initial: 2000, final: 500, discountPercent: 75, formatted: '' } }, 'EUR');
  expect(estimateTotal(items, p)).toEqual({ amount: 1500, currency: 'EUR', counted: 2, excluded: 1 });
});
```

```tsx
test('CartProvider persists and restores; add records the cart signal once', async () => { /* add → saveCart en store; re-render nuevo provider con el mismo store → count 1; record llamado 1 vez con ('cart', genres) */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `cart.ts`, `cartStore.ts` y `CartProvider`.** El proveedor carga del store al montar. Las acciones hechas antes de terminar la carga se aplican encima del estado cargado, igual que en `ProfileProvider`. Guarda con un debounce de 500 ms y fuerza el guardado al pasar a segundo plano. Se monta en `_layout.tsx` dentro de `ProfileProvider`.
- [ ] **Step 4: Ejecutar** `npx jest` y `npx tsc --noEmit` → todo en verde.
- [ ] **Step 5: Commit**

```bash
git add mobile
git commit -m "feat(mobile): local-first cart with price at add time"
```

---

### Task 4: Sincronización con Firestore

**Files:**
- Create: `mobile/src/cart/cartRemote.ts`, `mobile/src/cart/cartSync.ts`
- Modify: `mobile/src/cart/cart.ts` (añadir `mergeCarts`), `mobile/src/cart/CartProvider.tsx`, `mobile/src/settings/SettingsProvider.tsx` (espejo en `users/{uid}`)
- Test: `mobile/test/mergeCarts.test.ts`, `mobile/test/cartSync.test.ts`

**Interfaces:**
- Consumes: `AuthState`/`useAuth()` (Task 1), `CartState`/`CartItem` (Task 3), `Settings` (Task 2).
- Produces:
  ```ts
  export function mergeCarts(local: CartState, remote: CartState): { merged: CartState; toPush: CartItem[] }
  // por appid gana el updatedAt mayor (empate: gana local); toPush = los que ganan en local y difieren de remote
  export interface CartRemote {
    pull(uid: string): Promise<CartState>;
    push(uid: string, items: CartItem[]): Promise<void>;           // writeBatch, set por appid
    saveSettings(uid: string, s: { region: string; language: string }): Promise<void>;
  }
  export function firestoreCartRemote(): CartRemote
  export interface SyncDeps { remote: CartRemote; timeoutMs?: number }  // timeoutMs por defecto 15000
  export async function syncCart(uid: string, local: CartState, deps: SyncDeps): Promise<CartState>  // devuelve merged; lanza si pull/push fallan o caducan
  ```
  El `CartProvider` sincroniza en tres momentos: cuando el estado de auth pasa a `ready` (y cada vez que cambia el `uid`), tras cada cambio local (con debounce de 2 s) y al volver a primer plano. Nunca hay dos sincronizaciones a la vez; si llega un cambio durante una, se repite al terminar. Si falla, el carrito local no cambia y se reintenta en el siguiente disparador. Sin Firebase configurado o con auth `offline`, no se sincroniza.

- [ ] **Step 1: Escribir los tests que fallan**

```ts
test('newer side wins per game; tombstones are respected', () => {
  const local = { '1': item(1, { updatedAt: 10 }), '2': item(2, { updatedAt: 5, deleted: true }) };
  const remote = { '1': item(1, { updatedAt: 3 }), '2': item(2, { updatedAt: 4 }), '3': item(3, { updatedAt: 7 }) };
  const { merged, toPush } = mergeCarts(local, remote);
  expect(merged['2'].deleted).toBe(true);                  // borrado offline no resucita
  expect(merged['3']).toEqual(remote['3']);                 // llega lo del otro dispositivo
  expect(toPush.map((i) => i.appid).sort()).toEqual([1, 2]);
});
test('remote deletion newer than local add removes it', () => {
  const { merged } = mergeCarts({ '1': item(1, { updatedAt: 2 }) }, { '1': item(1, { updatedAt: 6, deleted: true }) });
  expect(merged['1'].deleted).toBe(true);
});
test('syncCart pulls, merges and pushes only what changed', async () => {
  const remote = fakeCartRemote({ u1: { '3': item(3, { updatedAt: 7 }) } });
  const merged = await syncCart('u1', { '1': item(1, { updatedAt: 10 }) }, { remote });
  expect(Object.keys(merged).sort()).toEqual(['1', '3']);
  expect(remote.pushed).toEqual([[1]]);
});
test('syncCart times out when the network hangs', async () => {
  jest.useFakeTimers();
  const p = syncCart('u1', {}, { remote: fakeCartRemote({}, { hang: true }), timeoutMs: 15000 });
  jest.advanceTimersByTime(15000);
  await expect(p).rejects.toThrow();
});
```

Test de `CartProvider` (con `fakeAuthService` y `fakeCartRemote`): con auth `ready` se sincroniza. Un `add` hecho offline (el remote falla) queda en local y se sube en la siguiente sincronización. Al iniciar sesión en otra cuenta (cambia el `uid`), el carrito local se fusiona con el de esa cuenta (Review Focus 2).

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `mergeCarts`, `syncCart` y `firestoreCartRemote`.** Rutas: `users/{uid}/cart/{appid}`. Ajustes en `users/{uid}`, con `set` y `merge: true`, y `updatedAt: serverTimestamp()` solo en el documento de usuario. El timeout se aplica a `pull` y a `push`, y el temporizador se limpia siempre.
- [ ] **Step 4: Conectar la sincronización en `CartProvider`.** En `SettingsProvider`, cuando hay usuario `ready`, guardar región e idioma en `users/{uid}` al cambiar y al iniciar sesión (con *best-effort*, ignorando los errores).
- [ ] **Step 5: Ejecutar** `npx jest` y `npx tsc --noEmit` → todo en verde.
- [ ] **Step 6: Verificar con Firebase real** (lo hace una persona, con el proyecto de `docs/firebase-setup.md` configurado):
  1. Añadir un juego desde la app y ver que aparece en `users/{uid}/cart` en la consola de Firestore.
  2. Quitarlo y ver que el documento queda con `deleted: true`.
- [ ] **Step 7: Commit**

```bash
git add mobile
git commit -m "feat(mobile): sync cart and settings with firestore"
```

---

### Task 5: Carrito desde el feed (botón, doble toque y animación)

**Files:**
- Create: `mobile/src/feed/tap.ts`, `mobile/src/components/CartButton.tsx`, `mobile/src/components/CartBurst.tsx`, `mobile/src/components/HeaderActions.tsx`
- Modify: `mobile/src/components/GameOverlay.tsx`, `mobile/src/components/TrailerItem.tsx`, `mobile/src/components/FeedList.tsx`, `mobile/app/index.tsx`, `mobile/app/game/[appid].tsx`
- Test: `mobile/test/tap.test.ts`, `mobile/test/CartButton.test.tsx`, `mobile/test/TrailerItem.test.tsx`, `mobile/test/FeedScreen.test.tsx`

**Interfaces:**
- Consumes: `useCart()` (Task 3), `useCopy()` (Task 2).
- Produces:
  ```ts
  export function createTapDetector(opts: { onSingle(): void; onDouble(): void; delayMs?: number; now?: () => number }): { tap(): void; cancel(): void }
  // delayMs por defecto 250: un segundo toque antes de delayMs → onDouble (y no onSingle); si no, onSingle tras delayMs
  // CartButton props: { inCart: boolean; onPress(): void }   (accesible: role button, label según estado)
  // CartBurst props: { trigger: number }   (cada incremento reproduce la animación: icono de carrito que crece y se desvanece, Animated de RN)
  // HeaderActions props: { count: number; onCart(): void; onSettings(): void }   (icono carrito con contador + icono ajustes)
  ```

- [ ] **Step 1: Escribir los tests que fallan**

```ts
test('single tap fires after the delay', () => {
  jest.useFakeTimers(); const onSingle = jest.fn(), onDouble = jest.fn();
  const d = createTapDetector({ onSingle, onDouble });
  d.tap(); jest.advanceTimersByTime(249); expect(onSingle).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1); expect(onSingle).toHaveBeenCalledTimes(1); expect(onDouble).not.toHaveBeenCalled();
});
test('double tap fires once and suppresses the single', () => {
  jest.useFakeTimers(); const onSingle = jest.fn(), onDouble = jest.fn();
  const d = createTapDetector({ onSingle, onDouble });
  d.tap(); jest.advanceTimersByTime(100); d.tap(); jest.advanceTimersByTime(500);
  expect(onDouble).toHaveBeenCalledTimes(1); expect(onSingle).not.toHaveBeenCalled();
});
```

```tsx
test('double tap on a trailer adds to cart and does not toggle sound', () => { /* TrailerItem con onToggleMute y onAddToCart mocks; dos press en 100 ms → onAddToCart 1, onToggleMute 0 */ });
test('overlay cart button toggles membership', () => { /* press → toggle; label cambia a "Remove from cart" */ });
test('header shows the cart count and navigates', () => { /* FeedScreen: tras añadir, badge "1"; press carrito → router.push('/cart'); ajustes → '/settings' */ });
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar.**
  - **`TrailerItem`:** usa `createTapDetector`. Un toque simple llama a `onToggleMute`; un doble toque llama a `onAddToCart` (solo añade, nunca quita) y dispara `CartBurst`. Cancela el detector al desmontar.
  - **`GameOverlay`:** añade `CartButton` encima del botón de sonido, con props `inCart` y `onToggleCart`.
  - **`FeedList`:** pasa `inCart(appid)`, `onAddToCart` y `onToggleCart`. Usa `cart.has` y `cart.add`/`toggle` con el precio de la región actual.
  - **Pantalla del feed:** `HeaderActions` a la derecha de la `FilterBar`, en la misma fila, sin tapar los chips.
  - **Ficha del juego:** un botón grande "Add to cart / In cart".
  - **Textos nuevos en `strings.ts` (en/es):** `addToCart`, `removeFromCart`, `inCart`, `cart`, `settings`.
- [ ] **Step 4: Ejecutar** `npx jest` y `npx tsc --noEmit` → todo en verde.
- [ ] **Step 5: Commit**

```bash
git add mobile
git commit -m "feat(mobile): add to cart from the feed with double tap and cart button"
```

---

### Task 6: Pantalla del carrito y "Llevar a Steam"

**Files:**
- Create: `mobile/src/store/storeCartProvider.ts`, `mobile/src/store/handoff.ts`, `mobile/app/cart.tsx`, `mobile/app/steam.tsx`
- Modify: `mobile/src/i18n/strings.ts`, `mobile/package.json` (`npx expo install react-native-webview expo-web-browser`)
- Test: `mobile/test/handoff.test.ts`, `mobile/test/storeCartProvider.test.ts`, `mobile/test/CartScreen.test.tsx`, `mobile/test/SteamScreen.test.tsx`

**Interfaces:**
- Consumes: `useCart()`, `visibleItems`, `estimateTotal`, `formatMoney`, `PriceLine`, `useCopy()`, `useCatalog()`.
- Produces:
  ```ts
  export interface StoreCartProvider {
    readonly name: string;                                   // 'Steam'
    readonly mode: 'guided' | 'direct';                     // hoy 'guided'; 'direct' si algún día hay API oficial
    gamePageUrl(appid: number): string;                     // https://store.steampowered.com/app/<appid>/
    cartUrl(): string;                                       // https://store.steampowered.com/cart/
    isAllowedUrl(url: string): boolean;                     // https y host en *.steampowered.com, *.steamcommunity.com, *.steamstatic.com
  }
  export const steamGuided: StoreCartProvider
  export type HandoffState = { appids: number[]; index: number; phase: 'game' | 'cart' };
  export function startHandoff(appids: number[]): HandoffState            // index 0, phase 'game' ('cart' si vacío)
  export function nextStep(s: HandoffState): HandoffState                  // avanza; tras el último → phase 'cart'
  export function currentUrl(s: HandoffState, p: StoreCartProvider): string
  export function progressLabel(s: HandoffState, t: Strings): string      // "Juego 2 de 5" / "Game 2 of 5"; en 'cart' → t.steamCart
  ```

- [ ] **Step 1: Escribir los tests que fallan**

```ts
test('handoff walks the games then the Steam cart', () => {
  let s = startHandoff([10, 20]);
  expect(currentUrl(s, steamGuided)).toBe('https://store.steampowered.com/app/10/');
  expect(progressLabel(s, en)).toBe('Game 1 of 2');
  s = nextStep(s); expect(currentUrl(s, steamGuided)).toBe('https://store.steampowered.com/app/20/');
  s = nextStep(s); expect(s.phase).toBe('cart'); expect(currentUrl(s, steamGuided)).toBe('https://store.steampowered.com/cart/');
  expect(nextStep(s)).toEqual(s);
});
test('only Steam https hosts are allowed inside the in-app browser', () => {
  expect(steamGuided.isAllowedUrl('https://store.steampowered.com/app/1/')).toBe(true);
  expect(steamGuided.isAllowedUrl('https://login.steampowered.com/')).toBe(true);
  expect(steamGuided.isAllowedUrl('https://steamcommunity.com/login')).toBe(true);
  expect(steamGuided.isAllowedUrl('http://store.steampowered.com/')).toBe(false);
  expect(steamGuided.isAllowedUrl('https://evil.com/?store.steampowered.com')).toBe(false);
  expect(steamGuided.isAllowedUrl('https://store.steampowered.com.evil.com/')).toBe(false);
});
```

```tsx
test('cart screen: current prices, total, price-at-add comparison only in same currency', () => { /* 2 items EUR, región EUR: total; item añadido en USD con región EUR: sin "was"; quitar → desaparece */ });
test('empty cart shows the empty message and no Steam button', () => {});
test('Steam screen: Next marks the current game carried and advances; last Next opens the cart page', () => {
  /* WebView mock (jest.mock('react-native-webview')): source.uri por paso; markCarried llamado por cada juego */
});
test('Steam screen never passes injected JS or message handlers to the WebView', () => {
  /* props del WebView: sin injectedJavaScript*, sin onMessage */
});
test('a navigation outside Steam is blocked and opened externally', () => {
  /* onShouldStartLoadWithRequest({ url: 'https://evil.com' }) → false y Linking.openURL llamado */
});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `storeCartProvider.ts` y `handoff.ts`.**
- [ ] **Step 4: Implementar `app/cart.tsx`.** Lista de `visibleItems`, cada fila con:
  - imagen (`headerImage`), nombre y `PriceLine` con el precio actual de la región;
  - si `priceAtAdd` tiene la misma moneda y el precio actual es menor, texto "Añadido a X" (`priceAtAdd.formatted`);
  - marca "Llevado a Steam" si `carriedAt`;
  - botón para quitar.

  Abajo, el total estimado (`estimateTotal` con `formatMoney`) y, si `excluded > 0`, una nota "N juegos sin precio en tu región". Botón "Llevar a Steam" → `router.push('/steam?appids=' + ids.join(','))`. Estado vacío con texto propio.
- [ ] **Step 5: Implementar `app/steam.tsx`.**
  - **Parámetro y barra:** lee `appids` (lista separada por comas; ignora valores no numéricos). Barra superior con `progressLabel`, botón "Siguiente →" ("Ir al carrito de Steam" en el último juego) y botón cerrar.
  - **Nativo:** `WebView` con `source={{ uri: currentUrl }}`. `onShouldStartLoadWithRequest` devuelve `steamGuided.isAllowedUrl(url)`; si no, `Linking.openURL(url)` y `false`. Sin `injectedJavaScript*`, `onMessage` ni ajustes de cookies (se dejan los valores por defecto).
  - **Web:** cada paso abre `currentUrl` con `WebBrowser.openBrowserAsync` o `window.open` en una pestaña nueva, y la barra sigue en la app.
  - **Al pulsar "Siguiente" en un juego:** `markCarried(appid)`.
  - **Al llegar a la fase `cart`:** muestra el carrito de Steam. Cerrar vuelve al carrito de la app.
- [ ] **Step 6: Ejecutar** `npx jest` y `npx tsc --noEmit` → todo en verde.
- [ ] **Step 7: Commit**

```bash
git add mobile
git commit -m "feat(mobile): cart screen and guided handoff to Steam"
```

---

### Task 7: Pantalla de ajustes (región, idioma, cuenta) y README

**Files:**
- Create: `mobile/app/settings.tsx`
- Modify: `mobile/src/i18n/strings.ts`, `README.md`
- Test: `mobile/test/SettingsScreen.test.tsx`

**Interfaces:**
- Consumes: `useSettings()`, `REGION_INFO`, `SUPPORTED_REGIONS`, `useAuth()`, `useCopy()`.

- [ ] **Step 1: Escribir los tests que fallan** (renderizado con `SettingsProvider`, `AuthProvider(fakeAuthService)` y `CatalogDataProvider(fakeFetch)`):

```tsx
test('choosing a region updates settings and shows its currency', () => { /* press 'México (MXN)' → settings.region 'mx' */ });
test('switching language re-renders the screen in Spanish', () => { /* press 'Español' → título 'Ajustes' */ });
test('anonymous user can register with email; errors are explained', async () => {
  /* email inválido → mensaje invalid-email; correo en uso → mensaje + botón "Iniciar sesión"; ok → muestra el email y "Cerrar sesión" */
});
test('signed-in user can sign out and request a password reset', async () => {});
```

- [ ] **Step 2: Ejecutar** → FAIL.
- [ ] **Step 3: Implementar `app/settings.tsx`.** Tres secciones:
  - **Región:** lista de las 13 regiones con nombre en el idioma actual y moneda; la seleccionada va marcada.
  - **Idioma:** English / Español.
  - **Cuenta:**
    - con usuario anónimo: texto explicando que registrarse guarda el carrito entre dispositivos, campos de correo y contraseña (mínimo 6 caracteres) y botones "Crear cuenta" e "Iniciar sesión";
    - con usuario registrado: el correo, "Cerrar sesión" y "Restablecer contraseña";
    - con Firebase sin configurar u `offline`: aviso de que la cuenta no está disponible ahora.

  Cada `AuthErrorCode` tiene su mensaje en `strings.ts` (en/es). Botón de volver.
- [ ] **Step 4: Ejecutar** `npx jest` y `npx tsc --noEmit` → todo en verde.
- [ ] **Step 5: Verificar en dispositivo** (lo hace una persona, con datos móviles o una red que no bloquee Steam):
  1. Cambiar el idioma y ver toda la app en español.
  2. Cambiar la región y ver los precios en la nueva moneda.
  3. Añadir con doble toque y con el botón, y ver el contador.
  4. En el carrito, comprobar el total.
  5. Hacer "Llevar a Steam" con 2 juegos, iniciar sesión en Steam dentro del navegador embebido, añadirlos al carrito de Steam con su botón y terminar en el carrito de Steam.
  6. Registrarse con correo, borrar los datos de Expo Go, iniciar sesión y ver el carrito recuperado.
- [ ] **Step 6: Actualizar `README.md`.** En "Estado", marcar el plan 3. En "Documentos", enlazar este plan y `docs/firebase-setup.md`. Añadir una sección corta "Cuenta y carrito" que explique: cuenta anónima, registro opcional, carrito sincronizado y por qué "Llevar a Steam" es un recorrido guiado (Steam no tiene API pública de carrito; con una API oficial sería un solo toque).
- [ ] **Step 7: Commit**

```bash
git add mobile README.md
git commit -m "feat(mobile): settings screen for region, language and account"
```
