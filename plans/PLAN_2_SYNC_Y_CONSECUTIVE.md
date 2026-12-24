# PLAN 2: Refactorización de Sincronización Observable (`/get-from-api`) e Implementación Integral de Consecutivos (`consecutive/:first/:second`)

> **Rol:** Staff Full-Stack Architect (NestJS + Angular Sakai PrimeNG)  
> **Alcance:**  
> 1. **Fase Previa Obligatoria (Backend + Contrato Real-Time):** Refactorización de `@Get('/get-from-api')` (`fetchData` + `addTirada`) para eliminar la ejecución ciega en background y garantizar certeza de datos en el Frontend.  
> 2. **Módulo Objetivo #1:** Refinamiento orientado a decisiones de `@Get('consecutive/:first/:second')` y su implementación completa en **Angular + Sakai PrimeNG**.

---

## 1. Diagnóstico Técnico: ¿Por qué `@Get('/get-from-api')` actual compromete las decisiones?

Al auditar `Pick3Controller.getApiValues()` (`src/pick3/pick3.controller.ts`, líneas 15–29) y `Pick3Service.fetchData()` / `addTirada()` (`src/pick3/pick3.service.ts`, líneas 122–252), se detectaron **5 problemas críticos** que afectan directamente la precisión de `consecutive/:first/:second`:

| # | Problema Actual en Código | Impacto en el Frontend y en la Toma de Decisiones |
| :- | :--- | :--- |
| **1** | **Fire-and-Forget ciego (`setTimeout` sin `await`):** El controlador retorna `'OK TODO...'` en milisegundos mientras la descarga e inserción siguen corriendo en segundo plano. | El Frontend cree que la actualización terminó, consulta `consecutive/:first/:second` inmediatamente y **analiza datos viejos/incompletos**, induciendo decisiones erróneas. |
| **2** | **Fechas quemadas en `fetchData`:** `fromDate = '${year}-11-01'` y `flag = '2026-12-31'`. | Obliga a modificar código manualmente y re-descarga decenas de días que ya existen en `tb_pick3`. |
| **3** | **Retardo artificial innecesario en BD local:** `sleep(500)` en el controlador por **cada** sorteo devuelto, incluso cuando `addTirada` detecta que ya existe en PostgreSQL. | Añade decenas de segundos de espera inútil (el *rate-limit* solo debe aplicarse entre llamadas HTTP externas a `api.bolitacuba.com`, nunca a lecturas locales en Postgres). |
| **4** | **Sin Mutex / bloqueo de concurrencia:** Dos clics en "Sincronizar" lanzan dos bucles simultáneos sobre `addTirada` y `makeHistory`. | Riesgo de condición de carrera (*race condition*) duplicando incrementos `+1` en los JSONB de `tb_pick3_history`. |
| **5** | **Sin contexto del último par consecutivo:** Al finalizar no informa qué sorteos nuevos entraron ni cuáles quedaron como penúltima ($D_1$) y última tirada ($D_2$). | El usuario tiene que averiguar manualmente qué números poner en `first` y `second` sin saber si falta algún turno (`Día` o `Noche`). |

---

## 2. Parte A (Prerrequisito): Plan de Refactorización del Motor de Sincronización

### 2.1 Flujo Arquitectónico de Sincronización Confiable

```mermaid
sequenceDiagram
    autonumber
    participant UI as Angular (Sakai UI)
    participant Ctrl as Pick3Controller
    participant Sync as Pick3Service (Sync Engine)
    participant Ext as API Externa (bolitacuba)
    participant DB as PostgreSQL (tb_pick3 + history)

    UI->>Ctrl: GET /pick3/sync/status
    Ctrl-->>UI: Estado actual + Últimas 2 tiradas (D1, D2) + Freshness

    alt Sincronización Incremental Rápida (Día a Día)
        UI->>Ctrl: POST /pick3/sync (o GET /pick3/get-from-api)
        Ctrl->>Sync: syncFromExternalApi({ mode: 'INCREMENTAL' })
        Note over Sync: Activa Mutex (isSyncing = true)<br/>Calcula MAX(fechaExacta) - 1 día -> Hoy
        Sync->>Ext: GET tiradas (solo lotes faltantes, delay 1.5s entre lotes HTTP)
        Ext-->>Sync: Sorteos crudos
        Sync->>DB: Ordena ASC + Deduplica + Inserta SOLO nuevos + makeHistory()
        Note over Sync: Libera Mutex (isSyncing = false)
        Sync-->>Ctrl: ISyncExecutionResult (JSON completo)
        Ctrl-->>UI: 200 OK { status: 'COMPLETED', insertedNew, activePair: D1->D2 }
    else Sincronización Histórica Larga (Progreso en Vivo)
        UI->>Ctrl: EventSource GET /pick3/sync/stream (SSE)
        Sync-->>UI: event: STARTED { totalBatches }
        Sync-->>UI: event: PROGRESS { percent: 45%, insertedNew: 12 }
        Sync-->>UI: event: COMPLETED { ISyncExecutionResult }
    end

    UI->>Ctrl: GET /pick3/consecutive/:D1/:D2 (con caché invalidada)
    Ctrl-->>UI: IConsecutiveSummaryResponse + DecisionInsights
```

### 2.2 Cambios Exactos a Realizar en Backend (`pick3-nest`)

#### Paso A.1 — Interfaces de Sincronización (`src/pick3/interface/sync-status.interface.ts`)
Definir contratos estrictos para que el Frontend tenga visibilidad absoluta:

```typescript
export type SyncJobState = 'IDLE' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';

export interface ISyncDrawSnapshot {
  id: number;
  fecha: string;          // YYYY-MM-DD
  dia: string;            // Ej. 'Martes'
  draw: 'Dia' | 'Noche';  // Turno normalizado
  fijo: string;           // 3 dígitos, ej. '168'
  number2Digits: string;  // 2 dígitos clave, ej. '68'
  decena: number;
  unidad: number;
}

export interface IActiveDecisionContext {
  penultimateDraw: ISyncDrawSnapshot | null; // Sorteo D1 -> parámetro :first
  latestDraw: ISyncDrawSnapshot | null;      // Sorteo D2 -> parámetro :second
  areStrictlyConsecutive: boolean;           // Validado con areConsecutiveDraws(D1, D2)
  expectedNextTurn: {                        // Sorteo D3 sobre el cual se tomará la decisión
    expectedDate: string;
    expectedDraw: 'Dia' | 'Noche';
  } | null;
}

export interface ISyncProgressEvent {
  state: SyncJobState;
  percentage: number;
  message: string;
  currentBatch: number;
  totalBatches: number;
  insertedNew: number;
  skippedExisting: number;
  result?: ISyncExecutionResult;
}

export interface ISyncExecutionResult {
  syncId: string;
  state: SyncJobState;
  mode: 'INCREMENTAL' | 'CUSTOM_RANGE';
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  range: { fromDate: string; toDate: string };
  metrics: {
    batchesRequested: number;
    batchesFailed: number;
    fetchedFromApi: number;
    uniqueEvaluated: number;
    insertedNew: number;
    skippedExisting: number;
  };
  errors: string[];
  decisionContext: IActiveDecisionContext;
}
```

#### Paso A.2 — Refactorización en `Pick3Service` (`src/pick3/pick3.service.ts`)
1. **Mantener `fetchData(year: number)` retrocompatible** (para no romper los tests unitarios existentes en `pick3.service.spec.ts`), delegando internamente en un nuevo método parametrizable `fetchDataByDateRange(fromDate: Date, toDate: Date, onBatchProgress?: (...) => void)`.
2. **Modificar `addTirada(tirada: IPickTirada): Promise<'INSERTED' | 'SKIPPED'>`:**
   - Si el sorteo ya existe (verificando tanto por `_id` como por clave lógica `fechaExacta + turno normalizado` para máxima seguridad), retorna `'SKIPPED'` de inmediato **sin espera alguna**.
   - Si es nuevo, inserta en `tb_pick3`, actualiza `makeHistory(tirada)` y retorna `'INSERTED'`.
3. **Crear `syncFromExternalApi(options?: { fromDate?: string; toDate?: string; year?: number }): Promise<ISyncExecutionResult>`:**
   - **Mutex de Estado:** Si `this.currentSyncState === 'RUNNING'`, lanza `ConflictException('Ya existe una sincronización en curso.')` para proteger `tb_pick3_history`.
   - **Rango Incremental Inteligente:** Si no se envían fechas explícitas, busca la última tirada en `tb_pick3`:
     - `fromDate = últimaFecha - 1 día` (cubre cualquier turno `Noche` pendiente del último día registrado).
     - `toDate = hoy` (fin del día local).
     - *Resultado:* En el uso diario, pasa de tardar **>60 segundos** a **~1.5–2 segundos**, pudiendo esperarse directamente con `await` desde Angular.
   - **Emisión Reactiva (`Subject<ISyncProgressEvent>`):** En cada lote de 5 días y al insertar tiradas nuevas, emite el porcentaje exacto para clientes suscritos por SSE.
   - **Construcción de `decisionContext`:** Al terminar, toma las 2 últimas tiradas únicas ordenadas (`getSortedUniqueDraws()`), verifica con `areConsecutiveDraws(D1, D2)` que no falte ningún sorteo intermedio y calcula el turno objetivo $D_3$.

#### Paso A.3 — Endpoints Limpios en `Pick3Controller` (`src/pick3/pick3.controller.ts`)
Eliminar el `for + setTimeout` del controlador y exponer:
- `@Get('get-from-api')` y `@Post('sync')`: Ejecutan `return await this.pick3Service.syncFromExternalApi(query)` devolviendo `ISyncExecutionResult` **solo cuando el proceso realmente terminó**.
- `@Get('sync/status')`: Retorna `{ state, progress, lastResult, decisionContext }` en `< 20ms` (ideal al cargar la vista en Angular).
- `@Sse('sync/stream')`: Stream Server-Sent Events en tiempo real para rangos largos con barra de progreso viva en Sakai.

---

## 3. Parte B: Plan Detallado para `1- @Get('consecutive/:first/:second')`

Una vez garantizado que la base de datos está sincronizada hasta el último sorteo real, el módulo de consecutivos debe transformar datos crudos en **criterios estadísticos accionables**.

### 3.1 Mejoras Estratégicas en el Endpoint `@Get('consecutive/:first/:second')`

Actualmente `getConsecutiveNumbersSummary(first, second)` ya calcula con precisión:
1. `numberSummary` (secuencia exacta de 2 dígitos, ej. `98 -> 68`).
2. `decenaSummary` (transición de decenas, ej. `9 -> 6`).
3. `unidadSummary` (transición de unidades, ej. `8 -> 8`).

Para **tomar decisiones acertadas**, se planifican **3 mejoras clave no disruptivas** (100% retrocompatibles con las propiedades actuales):

1. **Filtro Opcional de Turno del 3er Sorteo (`?targetDraw=all|dia|noche`):**
   - No se comporta igual una transición cuyo desenlace $D_3$ se juega en el sorteo de **Día** (`Dia -> Noche -> [DIA]`) que una que se juega en **Noche** (`Noche -> Dia -> [NOCHE]`). Filtrar opcionalmente por el turno de $D_3$ afina drásticamente la probabilidad contextual.
2. **Semáforo de Confianza Estadística (`sampleConfidence`):**
   - Una secuencia exacta `98 -> 68` puede haber ocurrido solo 2 veces en la historia (si salió `45` una vez, dirá `50%` o `100%`, lo cual es engañoso si no se advierte el tamaño muestral), mientras que `Decena 9 -> Decena 6` ocurrió 48 veces y `Unidad 8 -> Unidad 8` ocurrió 52 veces.
   - Se clasificará cada dimensión según `totalWithNextDraw`:
     - `HIGH` ($n \ge 25$): Alta fiabilidad estadística.
     - `MEDIUM` ($10 \le n < 25$): Tendencia moderada.
     - `LOW` ($1 \le n < 10$): Muestra pequeña (apoyarse en Decenas y Unidades).
     - `NONE` ($n = 0$): Sin antecedentes.
3. **Motor de Candidatos por Convergencia (`decisionInsights`):**
   - Cruza las **Top 4 Decenas** más probables tras `Dec1 -> Dec2` con las **Top 4 Unidades** más probables tras `Uni1 -> Uni2`, formando candidatos `DU` y calculando un **Índice de Convergencia Ponderado**:
     $$\text{Score}(DU) = 0.45 \cdot P(\text{Dec}=D) + 0.45 \cdot P(\text{Uni}=U) + 0.10 \cdot P(\text{Exacto}=DU)$$
   - Marca con `isTripleMatch: true` aquellos candidatos que dominan simultáneamente en Decena, Unidad **y** ya han salido como número exacto en `numberSummary.topNumbers`.
   - Incluye `isActiveInLatestDraw: boolean` (verdadero cuando `occurrences[0]?.nextDraw === null`, confirmando que esta secuencia es la que está **en juego ahora mismo**).

---

### 3.2 Arquitectura y Diseño UI/UX en Angular + Sakai PrimeNG (`/consecutive`)

#### Diagrama de Flujo de Decisión en el Frontend

```mermaid
flowchart TD
    Enter["Usuario abre /consecutive en Sakai"] --> CheckStatus["ConsecutiveStore carga GET /pick3/sync/status"]
    CheckStatus --> FreshCheck{"¿BD al día y par\nD1->D2 consecutivo?"}

    FreshCheck -- "No / Desactualizado" --> AlertBanner["Banner Ámbar Sakai: 'Datos pendientes de sincronizar'\nBotón: Sincronizar con API Oficial"]
    AlertBanner --> RunSync["Dispara Sync + Barra Progreso SSE en vivo"]
    RunSync -- "Evento COMPLETED" --> AutoFill["Auto-carga D1 (:first) y D2 (:second)\n+ Pre-selecciona Turno esperado de D3"]

    FreshCheck -- "Sí (Verde)" --> AutoFill
    AutoFill --> QueryAPI["rxResource -> GET /pick3/consecutive/:first/:second?targetDraw=..."]
    QueryAPI --> Render4Zones["Renderiza las 4 Zonas de Toma de Decisiones (OnPush)"]
```

#### Estructura de Componentes del Feature (`src/app/features/consecutive-lab/`)

```text
src/app/features/consecutive-lab/
├── consecutive-lab.routes.ts
├── state/
│   ├── sync-orchestrator.store.ts          # Estado global/compartido de Sync (IDLE/RUNNING/COMPLETED + SSE)
│   └── consecutive-decision.store.ts       # Signals: first, second, targetDraw, rxResource y selectores derivados
├── pages/
│   └── consecutive-lab-page.component.ts   # Smart Container (Sakai Grid 12 columnas)
└── components/                             # Dumb Components (ChangeDetectionStrategy.OnPush)
    ├── sync-freshness-bar.component.ts     # Barra superior: estado BD, últimas 2 tiradas reales y botón Sync con p-progressbar
    ├── sequence-builder-card.component.ts  # Selector visual [Bola D1] -> [Bola D2] -> [? Turno D3] + Invertir + Auto-cargar
    ├── decision-convergence-panel.component.ts # Podio de candidatos convergentes (Decena x Unidad + Triple Match + Confianza)
    ├── dimension-breakdown-tabs.component.ts   # Comparativa 3 dimensiones (Exacto | Decenas | Unidades) con p-chart y p-progressbar
    └── consecutive-timeline-table.component.ts # Evidencia histórica auditable: [Sorteo 1] -> [Sorteo 2] -> [Desenlace D3 / EN JUEGO]
```

#### Detalle Visual de las 4 Zonas en Plantilla Sakai

1. **Zona Superior — Barra de Certeza y Sincronización (`SyncFreshnessBar`):**
   - Muestra el contexto real devuelto por `sync/status`:
     - *"Última secuencia oficial en BD: **Lun 21 Noche (98)** ➔ **Mar 22 Día (68)** · Próximo sorteo a decidir: **Mar 22 Noche**"*
   - Indicador de integridad:
     - Tag Verde (`p-tag severity="success"`): `Secuencia Continua Verificada`.
     - Tag Rojo/Ámbar (`p-tag severity="warn"`): `Salto detectado entre sorteos — Sincronice antes de decidir`.
   - Botón **`Sincronizar Sorteos`**: Mientras `syncStore.isRunning()` es `true`, deshabilita el botón de análisis final, muestra `p-progressbar` con el porcentaje real del stream SSE y al terminar muestra un `p-toast` con *"Sincronización completada: +2 sorteos nuevos incorporados"* refrescando automáticamente la consulta.

2. **Zona 1 — Constructor de Secuencia (`SequenceBuilderCard`):**
   - Dos selectores numéricos rápidos (`00`–`99`) representados con esferas `LotteryBall`, botón **`Usar Secuencia Actual en Juego`** (un clic rellena `D1`, `D2` y el turno `D3`), botón **`Invertir (D2 ➔ D1)`** y selector `p-selectbutton` para turno de $D_3$: `[Todos | ☀️ Día | 🌙 Noche]`.
   - URL sincronizada (`/consecutive?first=98&second=68&targetDraw=noche`) para guardar o compartir escenarios.

3. **Zona 2 — Panel Ejecutivo de Toma de Decisiones (`DecisionConvergencePanel`):**
   - **4 KPIs Superiores Sakai:**
     1. **Decena Dominante para $D_3$:** `mostFrequentNextDecena` + `%` + Badge de Confianza (`ALTA/MEDIA/BAJA` según $n$).
     2. **Unidad Dominante para $D_3$:** `mostFrequentNextUnidad` + `%` + Badge de Confianza.
     3. **Número Exacto Histórico:** `mostFrequentNextNumber` + veces salido sobre `totalWithNextDraw`.
     4. **Top 5 Terminales Recomendados por Convergencia:** Chips interactivos ordenados por `Score` con estrella dorada (`pi-star-fill`) cuando hay **Triple Convergencia** (fuerte en Decena + fuerte en Unidad + antecedente directo en Número Exacto).

4. **Zona 3 y 4 — Desglose Estadístico Tri-Dimensional + Evidencia Auditable:**
   - **Grid de 3 Paneles (o `p-tabs` en móvil):**
     - **Panel Exacto (`98 ➔ 68`):** Top 10 números que salieron en $D_3$ con barras de peso relativo.
     - **Panel Decenas (`9_ ➔ 6_`):** Gráfico `p-chart` horizontal con las 10 decenas (`0`–`9`) coloreando en verde esmeralda las 3 decenas líderes.
     - **Panel Unidades (`_8 ➔ _8`):** Gráfico `p-chart` horizontal con las 10 unidades (`0`–`9`) coloreando las 3 unidades líderes.
   - **Tabla de Evidencia Histórica (`p-table`):**
     - Columnas: `#`, `Sorteo 1 (Fecha/Turno/Fijo)`, `Sorteo 2 (Fecha/Turno/Fijo)`, `Desenlace Sorteo 3 (Fecha/Turno/Fijo + Terminal resaltado)`.
     - Si la primera fila tiene `nextDraw === null`, se destaca con borde primario Sakai y etiqueta **`🎯 EN JUEGO AHORA`**.

---

## 4. Orden Exacto de Ejecución (Checklist de Implementación)

### Etapa 1 — Refactorización Backend de Sincronización (`pick3-nest`)
- [ ] **1.1** Crear `src/pick3/interface/sync-status.interface.ts` con `ISyncExecutionResult`, `ISyncProgressEvent` y `IActiveDecisionContext`.
- [ ] **1.2** Refactorizar `addTirada` en `src/pick3/pick3.service.ts` para retornar `'INSERTED' | 'SKIPPED'` sin retardos artificiales en registros omitidos.
- [ ] **1.3** Implementar `fetchDataByDateRange`, resolución incremental desde `MAX(fechaExacta) - 1 día`, Mutex anti-concurrencia y `syncFromExternalApi()` en `Pick3Service` (conservando `fetchData(year)` intacto para tests existentes).
- [ ] **1.4** Refactorizar `@Get('/get-from-api')` en `Pick3Controller` para hacer `await` real y añadir `@Post('sync')`, `@Get('sync/status')` y `@Sse('sync/stream')`.
- [ ] **1.5** Agregar pruebas unitarias en `pick3.service.spec.ts` y `pick3.controller.spec.ts` verificando bloqueo de concurrencia (`409`), conteo `insertedNew` vs `skippedExisting`, cálculo de `decisionContext` y finalización determinista.

### Etapa 2 — Enriquecimiento Backend de `consecutive/:first/:second` (`pick3-nest`)
- [ ] **2.1** Crear `src/pick3/interface/consecutive-summary.interface.ts` tipando toda la respuesta + `decisionInsights`.
- [ ] **2.2** Añadir filtro opcional `?targetDraw=all|dia|noche`, cálculo de `sampleConfidence` (`HIGH | MEDIUM | LOW | NONE`) y matriz `convergentCandidates` en `getConsecutiveNumbersSummary`.
- [ ] **2.3** Cubrir los nuevos campos y el filtro `targetDraw` con pruebas unitarias en Jest (`pnpm test`).
- [ ] **2.4** Habilitar `app.enableCors()` y `ValidationPipe` en `src/main.ts`.

### Etapa 3 — Implementación Frontend en Angular + Sakai PrimeNG
- [ ] **3.1** Implementar `SyncOrchestratorStore` en Angular conectando `GET /pick3/sync/status`, `POST /pick3/sync` y `EventSource` (`/pick3/sync/stream`) con invalidación automática del `getCacheInterceptor` cuando `insertedNew > 0`.
- [ ] **3.2** Implementar `ConsecutiveDecisionStore` (`Signals` + `rxResource`) sincronizado con parámetros de ruta/query (`:first`, `:second`, `targetDraw`).
- [ ] **3.3** Construir `SyncFreshnessBar`, `SequenceBuilderCard`, `DecisionConvergencePanel`, `DimensionBreakdownTabs` y `ConsecutiveTimelineTable` sobre el layout de **Sakai - PrimeNG**.
- [ ] **3.4** Verificar flujo completo E2E: *Sincronizar -> Confirmar finalización -> Auto-cargar últimas 2 tiradas reales -> Analizar convergencia para $D_3$*.
