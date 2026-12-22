# Plan Frontend: actualizar tiradas e historial de número

**Proyecto:** `pick3-front` (Angular 20 zoneless, PrimeNG 20, Sakai)
**Fecha:** 2026-12-22
**Estado:** propuesto, sin implementar

## 1. Alcance

| # | Endpoint | Resultado en el frontend |
|---|---|---|
| 1 | `GET /pick3/get-from-api` | Botón **Actualizar** en el header, con aviso visible mientras el proceso se ejecuta |
| 2 | `GET /pick3/history/:number` | Pantalla `/explorer` con el historial del **último número** o del que se indique, con UI de Sakai/PrimeNG |

**Dependencia auxiliar:** ninguno de los dos endpoints dice cuál fue la última tirada ni si la actualización terminó. Para ambas cosas se lee `GET /pick3/summary/recent-days`, que ya existe. No se crea ninguna pantalla para él.

**Fuera de alcance:** cambios en el backend y las demás pantallas (dashboard, consecutivos, día, efemérides).

## 2. Situación actual

Comprobado el 2026-12-22 con el backend en `:3000` y el frontend en `:4200`. `get-from-api` **no** se ejecutó, porque escribe en la base de datos; su comportamiento se describe a partir del código.

### 2.1 Qué ya existe

- `API_ENDPOINTS.SYNC_FROM_API` y `NUMBER_HISTORY`, y sus métodos en `HttpPick3AnalyticsRepository`.
- `/explorer` y `/explorer/:number`, `NumberExplorerComponent` y `NumberHistoryStore` (con cambios locales sin commit: hay que partir de ellos).
- Botón de sincronización en `/operations`, pero no en el header.
- Buscador del header, que ya navega a `/explorer/NN`.

### 2.2 Qué falla hoy

| # | Problema | Efecto |
|---|---|---|
| P1 | El DTO del historial no coincide con el JSON real (ver 2.3). El mapper usa `any`, así que compila | `/explorer/63` lanza `Cannot read properties of undefined (reading 'terminal')` y queda a medias |
| P2 | `findLatestDraw` busca `dia`/`noche` en `dailyBreakdown`, pero el backend envía `draws: []` | `/explorer` sin número queda **en blanco**, sin error |
| P3 | `safeDrawDate` hace `new Date('2026-09-24')`, que es medianoche UTC | En zonas UTC-5 se muestra el día anterior |
| P4 | `.heatmap-row` no tiene estilos dentro del grid, y los umbrales de color (5/15/30/50) superan los conteos reales (máximo 5 en el `63`) | Heatmap descolocado y casi de un solo color |
| P5 | `syncing` pasa a `false` al recibir la respuesta HTTP, que es inmediata | El usuario cree que terminó cuando acaba de empezar |

### 2.3 Contrato real de `history/:number`

| DTO actual (incorrecto) | JSON real |
|---|---|
| `mostFrequentNextNumber` / `Decena` / `Unidad` | `mostFrequentNumber` / `Decena` / `Unidad`, **pueden ser `null`** |
| `top10Numbers` | `topNumbers` (máximo 10) |
| no contemplado | `topDecenas`, `topUnidades` |
| `{ terminal, count, percentage }` | `{ value, count, percentage }` |
| `recentDraws[].drawDate` | `recentDraws[].fecha` (`"2026-09-24"`) |
| `recentDraws[].drawType` (`MIDDAY`/`EVENING`) | `recentDraws[].draw` (`"Dia"`/`"Noche"`) |
| `recentDraws[].number` | `recentDraws[].fijo` (`"663"`) |
| `fireball`, `createdAt` | no llegan; sí llegan `dia` y `corrido` |

- Acepta 1 a 3 dígitos o más y usa los dos últimos (`163` → `63`). Un valor no numérico devuelve `400`.
- `beforeNumber` llega como `100` cuando el número es `00`; el mapper ya lo convierte.
- `lastDate` es un timestamp UTC (`2026-09-25T02:35Z` para la noche del 24). Para mostrar la fecha es más fiable `recentDraws[0].fecha`.

### 2.4 Cómo se comporta `get-from-api`

1. Responde al instante con el **texto** `OK TODO...`; el trabajo sigue en segundo plano.
2. Consulta 11 ventanas de 5 días, con 1,5 s de pausa entre ellas (unos 17 s más la red).
3. Recorre las tiradas de más antigua a más reciente, con 0,5 s por tirada **aunque ya exista**. Con unas 104 tiradas son unos 52 s.
4. Duración estimada: **70 a 90 s**. Las tiradas nuevas aparecen al final.
5. No informa de progreso, fin ni errores.

Por tanto, el frontend debe **deducir** el estado consultando los datos. No se puede mostrar un porcentaje real.

## 3. Diseño: botón Actualizar

### 3.1 Estados

```
idle ──clic──> starting ──"OK"──> running ──datos nuevos y estables──> success
                  │                  ├──tiempo agotado sin cambios──> no-changes
                  └──fallo──> error <┴──3 consultas fallidas seguidas
```

| Estado | Botón | Aviso |
|---|---|---|
| `idle` | `pi-refresh`, "Actualizar" | ninguno |
| `starting` / `running` | deshabilitado, icono girando, "Actualizando… 0:34" | barra indeterminada bajo el header y toast inicial: "Puedes seguir usando la aplicación" |
| `success` | habilitado | toast verde: "2 tiradas nuevas. Última: 520 (Noche, 21/12/2026)" |
| `no-changes` | habilitado | toast informativo: "No se detectaron tiradas nuevas" |
| `error` | habilitado | toast rojo: "No se pudo actualizar", con la causa |

El texto de `no-changes` dice "no se detectaron" a propósito: desde el cliente no se distingue "no había nada nuevo" de "falló en segundo plano".

### 3.2 Detección del final

1. **Antes** de llamar al endpoint, guardar los `id` de `recent-days?days=60&draw=all` (`dailyBreakdown[].draws[].id`).
2. Llamar a `get-from-api` y comprobar que el texto empieza por `OK`.
3. Repetir la consulta cada 5 s. Las tiradas nuevas son los `id` que no estaban en la foto inicial.
4. `success`: hay tiradas nuevas y su número no cambia durante 3 consultas seguidas.
5. `no-changes`: pasan 180 s sin novedades. Si al agotarse el tiempo ya había novedades, es `success`.

La regla de las 3 consultas es una aproximación: si faltara una tirada antigua y otra reciente, podría avisar antes de guardar la segunda. La solución exacta está en la sección 8.

### 3.3 Repositorio

```ts
// domain/models/latest-draws.model.ts
export interface LatestDraw {
    id: number;
    date: string;            // YYYY-MM-DD
    shift: 'DIA' | 'NOCHE';
    number: string;          // "520"
    terminal: string;        // "20"
}
export interface DrawsSnapshot {
    ids: number[];
    latest: LatestDraw | null;
}

// domain/repositories/pick3-analytics.repository.ts
abstract getDrawsSnapshot(days?: number): Promise<DrawsSnapshot>; // 60 por defecto; el backend admite 7 a 365
```

Se usa un DTO mínimo propio (`dailyBreakdown[].draws[].id` y `recentDraws[0]`). El `RecentDaysResponseDto` actual también difiere del JSON real, pero corregirlo pertenece al dashboard.

`syncFromApi()` debe fallar si la respuesta no empieza por `OK`. Es necesario porque `vercel.json` reescribe **todas** las rutas a `index.html`: en producción, `/api/...` devolvería HTML con código 200 y parecería correcto.

### 3.4 `core/state/sync.store.ts`

Va en `core` porque lo comparten el header, `/operations` y el explorador.

```ts
export type SyncStatus = 'idle' | 'starting' | 'running' | 'success' | 'no-changes' | 'error';

const POLL_MS = 5_000;
const MAX_WAIT_MS = 180_000;
const STABLE_POLLS = 3;
const MAX_FAILURES = 3;

@Injectable({ providedIn: 'root' })
export class SyncStore {
    private readonly repository = inject(Pick3AnalyticsRepository);

    readonly status = signal<SyncStatus>('idle');
    readonly startedAt = signal<number | null>(null);
    readonly newDraws = signal(0);
    readonly latest = signal<LatestDraw | null>(null);
    readonly errorMessage = signal<string | null>(null);
    /** Aumenta cuando hay datos nuevos; las pantallas lo usan para recargar. */
    readonly dataVersion = signal(0);
    readonly isBusy = computed(() => this.status() === 'starting' || this.status() === 'running');

    async start(): Promise<void> {
        if (this.isBusy()) return; // evita dos ingestas simultáneas
        this.status.set('starting');
        this.startedAt.set(Date.now());
        this.newDraws.set(0);
        this.errorMessage.set(null);
        try {
            const before = new Set((await this.repository.getDrawsSnapshot()).ids);
            await this.repository.syncFromApi();
            this.status.set('running');
            await this.waitForNewDraws(before);
        } catch (e) {
            this.errorMessage.set(this.describe(e));
            this.status.set('error');
        }
    }

    private async waitForNewDraws(before: Set<number>): Promise<void> {
        const deadline = Date.now() + MAX_WAIT_MS;
        let found = 0;
        let stable = 0;
        let failures = 0;
        while (Date.now() < deadline && !(found > 0 && stable >= STABLE_POLLS)) {
            await new Promise((resolve) => setTimeout(resolve, POLL_MS));
            try {
                const snapshot = await this.repository.getDrawsSnapshot();
                const count = snapshot.ids.filter((id) => !before.has(id)).length;
                failures = 0;
                stable = count === found ? stable + 1 : 0;
                found = count;
                this.newDraws.set(count);
                this.latest.set(snapshot.latest);
            } catch (e) {
                if (++failures >= MAX_FAILURES) throw e;
            }
        }
        if (found > 0) this.dataVersion.update((v) => v + 1);
        this.status.set(found > 0 ? 'success' : 'no-changes');
    }
}
```

`describe(e)` traduce el error a un mensaje en español: sin conexión, error del servidor o respuesta inesperada. Al recargar la página se pierde el seguimiento, aunque el backend continúe; se acepta en esta versión.

### 3.5 Interfaz

**`app.topbar.ts`**, como primer elemento de `.layout-topbar-actions`, fuera del menú que se oculta en móvil:

```html
<p-button
    [label]="sync.isBusy() ? 'Actualizando… ' + elapsed() : 'Actualizar'"
    [icon]="sync.isBusy() ? 'pi pi-refresh pi-spin' : 'pi pi-refresh'"
    [disabled]="sync.isBusy()"
    [rounded]="true"
    size="small"
    ariaLabel="Actualizar tiradas"
    styleClass="topbar-sync"
    (onClick)="sync.start()" />

@if (sync.isBusy()) {
    <p-progressbar mode="indeterminate" class="topbar-sync-progress" />
}
```

- `elapsed()` se calcula con un signal que avanza cada segundo mientras `isBusy()`. Limpiar el intervalo al terminar y al destruir el componente.
- `_topbar.scss`: barra absoluta en el borde inferior del header, de 3 px. Por debajo de 992 px, mostrar solo el icono.
- Añadir una región `aria-live="polite"` que anuncie los cambios de estado, pero no cada segundo.

**`app.config.ts` y `app.layout.ts`:** registrar `MessageService` en la raíz y añadir `<p-toast key="global" />` al layout. Un `effect` sobre `sync.status()` en `AppLayout` emite los avisos, así llegan en cualquier pantalla.

**`/operations`:** su botón pasa a llamar a `SyncStore.start()`, con el mismo estado. Se eliminan `syncing`, `syncMessage` y `syncFromApi` de `DrawsOperationsStore` para no poder lanzar dos procesos.

## 4. Diseño: historial de número

### 4.1 Corregir el contrato

- `NumberHistoryResponseDto`: ajustarlo a la tabla 2.3.
- `number-history.model.ts`:

```ts
export interface TransitionSummary {
    totalTransitions: number;
    mostFrequentNumber: TransitionEntry | null;
    mostFrequentDecena: TransitionEntry | null;
    mostFrequentUnidad: TransitionEntry | null;
    topNumbers: TransitionEntry[];
    topDecenas: TransitionEntry[];
    topUnidades: TransitionEntry[];
    allCounts: Record<string, number>;
}
export interface HistoryDraw {
    id: number;
    date: string;
    shift: 'DIA' | 'NOCHE';
    number: string;
    centena: number;
    decena: number;
    unidad: number;
    corrido: string;
}
```

- Mapper: `value` → `terminal`, `fecha` → `date`, `fijo` → `number`, `draw` → `shift`. Tipar la entrada, **sin `any`**. Crear `toHistoryDraw` y no modificar `toDraw`, que usan otras pantallas.
- `lastSeenIsoDate`: usar `recentDraws[0]?.fecha ?? lastDate`.
- `SafeDrawDatePipe`: si el valor es `YYYY-MM-DD`, construir la fecha local con `new Date(y, m - 1, d)`.

### 4.2 Último número o el indicado

`NumberHistoryStore` queda con una sola función de entrada. `resource` ya descarta las respuestas obsoletas, por lo que sobran `resolveToken`, `resolveFromRoute`, `loadLastSavedNumber` y `findLatestDraw`.

```ts
private readonly requested = signal<string | null>(null); // null = último número

readonly historyResource = resource({
    params: () => ({ number: this.requested(), version: this.sync.dataVersion() }),
    loader: async ({ params }) => {
        const number = params.number ?? (await this.repository.getDrawsSnapshot(7)).latest?.terminal;
        return number ? this.repository.getNumberHistory(number) : null;
    }
});

readonly isLatest = computed(() => this.requested() === null);

/** Sin argumento carga el historial de la última tirada. */
loadHistory(number?: string | null): void {
    this.requested.set(number?.trim() || null);
}
```

- El componente llama a `store.loadHistory(params.get('number'))` cuando cambia la ruta.
- `version` provoca la recarga cuando termina una actualización. En `/explorer` aparece entonces el nuevo último número; en `/explorer/63` se refresca el 63.
- Si falla la búsqueda del último número, el error llega a `historyResource.error()` y se muestra, en lugar de dejar la página en blanco.

### 4.3 Qué se muestra

Usar la clase `card` de Sakai, la rejilla de Tailwind (`grid grid-cols-12 gap-8`) y los tokens del tema, para que funcione en claro y oscuro.

| Bloque | Datos | Componente |
|---|---|---|
| Buscador | número de 1 a 3 dígitos; botón "Último número" | `p-iconfield`, `pInputText`, `p-button` |
| Cabecera | `terminal`; etiqueta "Última tirada" si `isLatest()` | `app-lottery-ball`, `p-tag` |
| Indicadores (4) | apariciones, última fecha, número anterior y siguiente (con enlace) | `card`, como `statswidget` |
| Pestañas Después / Antes | `nextTransitions` / `previousTransitions` | `p-tabs` |
| ↳ Más frecuentes | número, decena y unidad, con conteo y porcentaje; "Sin datos" si es `null` | `card` |
| ↳ Top 10 números | `topNumbers` | `p-table` con `p-progressbar`; la fila enlaza a su historial |
| ↳ Decenas y unidades | `topDecenas`, `topUnidades` | `p-chart` de barras, ordenado de 0 a 9 |
| Pestaña Heatmap | `allCounts` de Después | `app-transition-heatmap` corregido |
| Últimas apariciones | `recentDraws`: fecha, día, turno, fijo, corrido | `p-table`, `app-draw-shift-badge` |

- **Un solo componente** `number-transition-panel`, con inputs `summary` y `title`, sirve para Después y Antes; hoy la plantilla está duplicada.
- Escalar las barras del Top 10 respecto al primero: los porcentajes reales rondan el 4 % y apenas se verían. El texto conserva el porcentaje real.
- Heatmap: añadir `.heatmap-row { display: contents; }`, calcular la intensidad respecto al máximo del número y navegar a `/explorer/NN` al pulsar una celda.
- Rotular como "más frecuente" y no "más probable": son conteos históricos, no predicciones.
- Quitar `get data(): any` y usar los tipos del modelo.

### 4.4 Estados de la pantalla

| Situación | Se muestra |
|---|---|
| Cargando | `p-skeleton` con la forma de la pantalla |
| Error de red o 5xx | `app-empty-or-error-state` con "Reintentar" |
| `400` (número no válido, p. ej. `/explorer/abc`) | "Número no válido" y el buscador |
| Base de datos vacía (`null`) | "Aún no hay tiradas" y el botón Actualizar |
| `totalOccurrences === 0` | "Este número no tiene apariciones" |

## 5. Fases

Cada fase deja la aplicación funcionando y puede ser un commit.

**Fase 1. Corregir el historial (P1, P2, P3)**
- [ ] DTO, modelo y mapper de historial
- [ ] `getDrawsSnapshot` en el repositorio
- [ ] `NumberHistoryStore.loadHistory(number?)` (sin `version` todavía) y conexión con la ruta
- [ ] Fechas en `SafeDrawDatePipe`
- [ ] Ajustar la plantilla actual a los nombres nuevos
- **Hecho cuando:** `/explorer` muestra el último número y `/explorer/63` se ve completo, ambos sin errores en consola.

**Fase 2. Botón Actualizar (P5)**
- [ ] `SyncStore` y validación de la respuesta `OK`
- [ ] `MessageService` y `p-toast` globales
- [ ] Botón, tiempo transcurrido y barra en el header
- [ ] `version` en `NumberHistoryStore`
- [ ] `/operations` usa `SyncStore`
- **Hecho cuando:** el aviso se mantiene al cambiar de pantalla, no se puede lanzar dos veces y el historial se recarga al terminar.

**Fase 3. Interfaz Sakai (P4)**
- [ ] `number-transition-panel`, tablas y gráficos
- [ ] Heatmap
- [ ] Buscador, "Último número" y estados de 4.4
- [ ] Revisión en móvil, tema claro y tema oscuro

**Fase 4. Pruebas y cierre**
- [ ] Pruebas de la sección 6
- [ ] `npm run build` sin errores

## 6. Pruebas

No hay archivos `.spec.ts` en `src`. Se crean con Karma/Jasmine, ya configurado, y un repositorio falso.

| Archivo | Casos |
|---|---|
| `pick3-analytics.mapper.spec.ts` | JSON real de `history/63`; `mostFrequent*` en `null`; `beforeNumber` 100 → `00`; `Dia`/`Noche` |
| `format.pipes.spec.ts` | `2026-09-24` se muestra como día 24 |
| `sync.store.spec.ts` | éxito, sin cambios, error al iniciar, 3 fallos seguidos, un fallo aislado, doble clic |
| `number-history.store.spec.ts` | con número, sin número, base vacía, recarga al cambiar `dataVersion` |

En `sync.store.spec.ts`, usar reloj simulado para no esperar los tiempos reales.

**Prueba manual** (la primera escribe en la base de datos):
1. Pulsar Actualizar, navegar entre pantallas y esperar el aviso final.
2. Detener el backend y pulsar Actualizar: debe aparecer el error y habilitarse el botón.
3. Abrir `/explorer`, `/explorer/63`, `/explorer/00`, `/explorer/163` y `/explorer/abc`.

## 7. Archivos afectados

**Nuevos**
- `src/app/core/state/sync.store.ts`
- `src/app/domain/models/latest-draws.model.ts`
- `src/app/features/number-explorer/components/number-transition-panel.component.ts`
- los cuatro `.spec.ts`

**Modificados**
- `src/app.config.ts`
- `src/app/layout/component/app.topbar.ts`, `app.layout.ts`
- `src/assets/layout/_topbar.scss`
- `src/app/domain/models/number-history.model.ts`
- `src/app/domain/repositories/pick3-analytics.repository.ts`
- `src/app/infrastructure/dto/recent-days-response.dto.ts`
- `src/app/infrastructure/mappers/pick3-analytics.mapper.ts`
- `src/app/infrastructure/repositories/http-pick3-analytics.repository.ts`
- `src/app/features/number-explorer/` (componente y store)
- `src/app/features/draws-operations/` (componente y store)
- `src/app/shared/pipes/format.pipes.ts`
- `src/app/shared/ui/transition-heatmap/transition-heatmap.component.ts`

## 8. Riesgos y pendientes del backend

El frontend no puede resolver estos puntos:

1. **El botón dejará de traer tiradas a partir del 27 de diciembre de 2026.** `fetchData` tiene fijas las fechas: año 2026, inicio el 1 de noviembre y límite el 31 de diciembre. La última ventana que consulta termina el 26 de diciembre. Convendría calcular el rango desde la última tirada guardada hasta hoy, lo que además reduciría mucho la espera.
2. **No hay estado del proceso.** Un `GET /pick3/sync-status` con `{ running, processed, total, error }` permitiría mostrar progreso real y sustituir la detección de 3.2. Solo cambiaría `SyncStore`.
3. **No hay bloqueo en el servidor.** Dos pestañas o dos usuarios pueden lanzar ingestas a la vez y duplicar tiradas o conteos. El botón deshabilitado solo protege una pestaña.
4. **Producción:** `vercel.json` necesita una regla para `/api` hacia el backend, antes de la regla general. El proxy actual solo funciona en desarrollo.



**REVISION DETALLADA**
Analyzed PLAN_SYNC_E_HISTORIAL.md:L1-387
Ran git status and project file inventory
Ran fetch real backend JSON for history and recent-days
Analyzed number-history.store.ts:L1-74
Analyzed number-history.model.ts:L1-25
Analyzed pick3-analytics.mapper.ts:L1-171
Analyzed recent-days-response.dto.ts:L1-191
Analyzed format.pipes.ts:L1-26
Analyzed draws-operations.store.ts:L1-46
Analyzed get-cache.interceptor.ts:L1-38
Ran inspect backend source for plan claims
Analyzed pick3.controller.ts:L1-35
Analyzed pick3.service.ts:L120-250
Analyzed pick3.service.ts:L560-690
Analyzed recent-days-summary.interface.ts:L1-86
Analyzed pick3.service.ts:L1780-1940
Analyzed day-summary.interface.ts:L1-48
Analyzed pick.entity.ts:L1-61
Ran check recent-days window logic and toast usage
Analyzed transition-heatmap.component.ts:L1-81
Ran check uncommitted explorer changes and layout files

**Sí se puede implementar.** No pide nada que el stack no tenga ya (Angular 20 zoneless, `resource`, PrimeNG 20, Karma), y lo revisé contra el código del frontend y de `pick3-nest`: el diagnóstico es correcto. Pero hay un riesgo de fechas que conviene decidir antes de empezar. No pude probar los endpoints en vivo porque el backend en `:3000` no estaba levantado.

### Lo que comprobé y es cierto
| Punto del plan | Resultado |
|---|---|
| P1: el contrato de `history/:number` no coincide | Correcto. El backend envía `mostFrequentNumber`, `topNumbers`, `topDecenas`, `{ value, count, percentage }` y `recentDraws` con `fecha`, `draw` y `fijo`. El DTO y el mapper del frontend usan otros nombres y `any` |
| P2: `/explorer` sin número queda en blanco | Correcto. El backend envía `dailyBreakdown[].draws[]`, no `dia`/`noche`, así que `findLatestDraw` nunca encuentra nada y el `catch` vacío oculta el fallo |
| P3: la fecha sale un día antes | Correcto. `fechaExacta` es una columna `date` y llega como `"YYYY-MM-DD"`; `new Date(...)` la toma como medianoche UTC |
| P4: heatmap descolocado y casi de un solo color | Correcto. Falta `.heatmap-row { display: contents }` y los umbrales fijos (5/15/30/50) no corresponden a los conteos reales |
| P5: el aviso termina antes que el proceso | Correcto. `get-from-api` devuelve `'OK TODO...'` al instante y sigue con `setTimeout` en segundo plano |
| Duración de unos 70 a 90 s | Correcto: 11 ventanas × 1,5 s, más 0,5 s por cada tirada, aunque ya exista |
| `vercel.json` manda todo a `index.html` | Correcto |
| Los cambios del explorador están sin commit | Correcto: `number-explorer.component.ts` y `number-history.store.ts` |

### Riesgos y huecos del plan
1. **Lo más urgente: el botón queda inútil en pocos días.** `fetchData` tiene fijo el rango del 1 de noviembre al 31 de diciembre de 2026, y la última ventana termina el 26 de diciembre. Hoy es 22: si solo se toca el frontend, el botón Actualizar trae datos unos 4 días más. Recomiendo corregir antes el backend: calcular el rango desde la última tirada guardada hasta hoy. Además, la espera bajaría de unos 80 s a pocos segundos.
2. **El aviso puede decir "terminado" demasiado pronto.** La regla de 3 consultas estables (15 s) falla si se guarda una tirada antigua que faltaba y la nueva llega después. Propongo añadir un tiempo mínimo antes de dar por terminado, de unos 60 a 75 s, porque las tiradas nuevas se guardan al final. Es una línea más en `waitForNewDraws`.
3. **En producción no funciona ningún endpoint, no solo el de sincronizar.** Sin una regla `/api` en `vercel.json`, toda la aplicación queda sin datos. Es aparte de este plan, pero bloquea igual cualquier despliegue.
4. **Dos sistemas de avisos a la vez.** `/operations` ya registra su propio `MessageService` y su `p-toast`. Al añadir el global con `key="global"`, hay que quitar el local o mantener las claves separadas para no ver avisos duplicados.
5. **Coste de la consulta repetida.** `recent-days` recorre todas las tiradas en cada llamada (unas 18 veces por actualización). En local no importa; en producción podría notarse. Pedir menos días tampoco lo abarata, porque el recorrido es completo igualmente.
6. **Detalles menores:**
   - Comparar `draw` sin distinguir mayúsculas ni acentos (`Dia`, `Día`, `Noche`).
   - El interceptor de caché realmente no cachea, así que no afecta a las consultas repetidas.
   - Las pruebas con reloj simulado funcionan porque los tests cargan `zone.js/testing`.

### Esfuerzo estimado
| Fase | Tamaño | Notas |
|---|---|---|
| 1. Corregir el historial | Pequeña (2–3 h) | Es la que más aporta: hoy `/explorer` no funciona |
| 2. Botón Actualizar | Media (3–4 h) | Depende del punto 1 de riesgos |
| 3. Interfaz Sakai | Media-alta (4–6 h) | Sobre todo plantilla y estilos |
| 4. Pruebas | Media (3 h) | Hoy no hay ningún `.spec.ts`; se parte de cero |

### Cómo lo haría
1. Hacer la **Fase 1 ya**: no depende del backend y arregla un fallo visible.
2. Antes de la Fase 2, decidir si se corrige `fetchData` en `pick3-nest`.
3. Añadir al plan el tiempo mínimo del punto 2 y el aviso duplicado del punto 4.

¿Empiezo por la Fase 1? ¿Y corrijo también `fetchData` en el backend, aunque el plan lo deja fuera de alcance?