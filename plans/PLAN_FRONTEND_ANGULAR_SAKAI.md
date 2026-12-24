# Plan Maestro de Ingeniería Frontend: Pick3 Analytics Suite (Angular + Sakai PrimeNG)

> **Rol:** Staff / Senior Frontend Architect  
> **Backend Origen:** `pick3-nest` (NestJS 11 + TypeORM + PostgreSQL)  
> **Stack Frontend Objetivo:** Angular 20/21 (Standalone + Signals + Zoneless) · PrimeNG v20/v21 · Plantilla Oficial **Sakai** (`@primeuix/themes` Aura + Tailwind CSS + `tailwindcss-primeui`) · Chart.js  
> **Estado del Documento:** Especificación Técnica Ejecutable v1.0

---

## 1. Resumen Ejecutivo y Visión del Producto

El backend **`pick3-nest`** procesa, deduplica y modela el historial estadístico y probabilístico de sorteos Pick 3 / Bolita (turnos **Día** y **Noche**), desglosando cada fijo de 3 dígitos (`centena`, `decena`, `unidad`) en su terminal clave de 2 dígitos (`00`–`99`) y manteniendo matrices de transición markovianas (`anterior ↔ siguiente`), comportamiento térmico reciente (`HOT`, `WARM`, `COLD`), análisis de secuencias consecutivas ($D_1 \rightarrow D_2 \rightarrow D_3$), patrones por día de la semana y efemérides de calendario.

El objetivo de este plan es construir **Pick3 Analytics Suite**, una aplicación web empresarial de inteligencia estadística sobre la plantilla **[Sakai - PrimeNG](https://sakai.primeng.org/)**, aplicando **Clean Architecture**, **reactividad fina basada 100% en Angular Signals**, **tipado estricto de extremo a extremo** y una experiencia visual de alto impacto para toma de decisiones rápidas en modo claro y oscuro.

> [!IMPORTANT]
> **Principio Rector de Arquitectura:** El frontend no recalcula reglas de negocio pesadas en el cliente ni acopla las vistas a la forma cruda del JSON del servidor. Consume los contratos agregados de `pick3-nest` a través de una capa de **Adaptadores y Mappers de Dominio**, garantizando resiliencia, testabilidad unitaria pura y desacoplamiento total entre UI (Sakai/PrimeNG) y transporte HTTP.

---

## 2. Auditoría del Backend Actual (`pick3-nest`) y Mapa de Datos

Antes de diseñar el frontend, se auditó el código fuente de `pick3-nest` para mapear cada endpoint, contrato de salida y consideración técnica de integración.

### 2.1 Catálogo de Endpoints Disponibles

| Módulo Funcional | Endpoint Canónico Recomendado | Parámetros / Payload | Contrato Backend / Respuesta |
| :--- | :--- | :--- | :--- |
| **Comportamiento Reciente (Dashboard)** | `GET /pick3/summary/recent-days` | `?days=7..180&draw=all\|dia\|noche` | `IRecentDaysSummaryResponse`: KPIs del rango, análisis térmico (`HOT`/`WARM`/`COLD`), atrasos (`drawsSinceLastSeen`), pares frecuentes, paridad par/impar, dobles (`00`..`99`), top 10 números y `dailyBreakdown`. |
| **Perfil e Historial de Número** | `GET /pick3/history/:number` | `:number` (`0`–`999`, normaliza a `00`–`99`) | Perfil del terminal, `totalOccurrences`, `lastDate`, `lastNumber`, `beforeNumber`, matrices `nextSummary` y `beforeSummary` (rankings + `allCounts`), y `recentDraws`. |
| **Secuencias Consecutivas** | `GET /pick3/consecutive` | `?first=X&second=Y` (o `/:first/:second`) | Triple análisis predictivo del 3er sorteo ($D_3$): `numberSummary` ($N_1 \rightarrow N_2$), `decenaSummary` ($Dec_1 \rightarrow Dec_2$) y `unidadSummary` ($Uni_1 \rightarrow Uni_2$) + ocurrencias encadenadas. |
| **Analítica por Día de Semana** | `GET /pick3/summary/day/:day` | `:day` (`lunes`..`domingo`), `?draw=all\|dia\|noche` | `IDaySummaryResponse`: `totalDraws`, número/decena/unidad líder, `topNumbers` (Top 10), `topDecenas` (Top 5), `topUnidades` (Top 5), distribución `allDecenas`/`allUnidades` y `recentDraws`. |
| **Analítica por Mes / Día (Efemérides)** | `GET /pick3/summary/date` | `?mes=1..12&dia=1..31&draw=all\|dia\|noche` | `IDateSummaryResponse`: soporta `MONTH_AND_DAY`, `MONTH_ONLY` y `DAY_ONLY`, rankings completos y últimas 10 tiradas del filtro. |
| **Registro Manual de Sorteo** | `POST /pick3/draw` | `CreateDrawDto` (`drawDate`, `drawType`, `number`, `fireball?`) | Registra en `pick3_draws` y actualiza atrasos en `pick3_number_stats` bajo transacción ACID (error `400` en duplicados `23505`). |
| **Sincronización API Externa** | `GET /pick3/get-from-api` | Sin parámetros | Dispara ingesta asíncrona en background hacia `tb_pick3` y `tb_pick3_history` (retorna texto `'OK TODO...'`). |

### 2.2 Hallazgos Técnicos Críticos Detectados en la Auditoría (Checklist Pre-Integración)

> [!WARNING]
> Durante la inspección del backend se identificaron **5 puntos técnicos** que deben contemplarse al conectar Angular con NestJS:
> 1. **CORS y `ValidationPipe` en `src/main.ts`:** Actualmente `main.ts` no invoca `app.enableCors()` ni `app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))`. Para desarrollo local Angular usará `proxy.conf.json` (`/api -> http://localhost:3000`), pero debe habilitarse CORS y `ValidationPipe` en NestJS para entornos integrados y validación efectiva de `CreateDrawDto`.
> 2. **Normalización del Caso `beforeNumber === 100`:** En `Pick3Service.getNumberHistorySummary` (línea 630), cuando `beforeNumber` es `0` (terminal `'00'`), el backend asigna `100`. El **Mapper de Dominio en Angular** debe normalizar `100 -> '00'` y aplicar `String(val).padStart(2, '0')` tanto a `lastNumber` como a `beforeNumber`.
> 3. **Dualidad de Tablas en `POST /pick3/draw`:** `recordNewDraw` escribe en `pick3_draws` (`MIDDAY`/`EVENING`), mientras que los 5 endpoints analíticos consultan `tb_pick3` (`Dia`/`Noche`) y `tb_pick3_history`. En el frontend se encapsulará el módulo de registro mediante un puerto `DrawsManagementPort` preparado para que, cuando el backend unifique `POST /pick3/draw` con `addTirada` + `makeHistory`, la UI refresque automáticamente todas las cachés analíticas sin cambiar un solo componente.
> 4. **Respuesta en Texto Plano en `/pick3/get-from-api`:** Devuelve `'OK TODO...'` (`text/html` o `text/plain`) y ejecuta la carga en segundo plano con `setTimeout`. El cliente `HttpClient` en Angular debe invocar este endpoint con `{ responseType: 'text' }` y presentar una notificación no bloqueante indicando que la sincronización corre en segundo plano.
> 5. ** Estandarización de Rutas Canónicas:** El controlador expone múltiples alias para un mismo recurso (ej. `/pick3/recent-days` y `/pick3/summary/recent-days`). El frontend consumirá **únicamente un endpoint canónico por caso de uso** centralizado en `api-endpoints.const.ts`.

---

## 3. Stack Tecnológico y Estándares de Ingeniería

| Capa / Dimensión | Elección Tecnológica | Estándar Aplicado |
| :--- | :--- | :--- |
| **Core Framework** | **Angular 20/21+** | 100% Standalone Components, `provideZonelessChangeDetection()`, Control Flow nativo (`@if`, `@for`, `@defer`). |
| **UI & Layout Shell** | **Sakai - PrimeNG v20/v21** | Design Tokens modernos (`@primeuix/themes` con preset **Aura**), soporte nativo Dark/Light Mode vía `LayoutService`. |
| **Estilos y Layout Grid** | **Tailwind CSS + `tailwindcss-primeui`** | Utility-first sincronizado con tokens semánticos de PrimeNG (`bg-surface-0`, `text-primary`, `border-surface`), cero CSS global duplicado. |
| **Visualización de Datos** | **PrimeNG Chart (`Chart.js` v4) + Custom CSS Grid Heatmaps** | Gráficos cargados perezosamente con `@defer (on viewport)` y matrices 10x10 nativas de alta densidad para transiciones `00`–`99`. |
| **Gestión de Estado** | **Angular Signals (`signal`, `computed`, `linkedSignal`, `rxResource`)** | Patrón **Feature Signal Store / Facade** sin boilerplate externo innecesario; estado derivado 100% declarativo y libre de fugas de suscripción. |
| **Calidad de Código** | **TypeScript 5.8+ Strict + ESLint + Prettier** | `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `ChangeDetectionStrategy.OnPush` forzado por linter. |
| **Testing** | **Vitest (Unit) + Playwright (E2E)** | Cobertura >85% en Mappers y Signal Stores; pruebas E2E de los flujos críticos de consulta estadística. |

---

## 4. Arquitectura Limpia (Clean Architecture + Feature-Sliced Design)

### 4.1 Diagrama de Capas y Flujo Reactivo de Datos

```mermaid
flowchart TD
    subgraph UI["Capa de Presentación (Sakai Shell + Smart/Dumb Components)"]
        Shell["Sakai AppLayout\n(Topbar Turno Global + Buscador 00-99 + Sidebar)"]
        Pages["Smart Pages (OnPush)\nDashboard | Historial # | Consecutivos | Días | Calendario | Admin"]
        Widgets["Shared UI Widgets (Dumb Components)\nLotteryBall | ThermalDigitCard | Heatmap10x10 | RankingChart"]
    end

    subgraph State["Capa de Aplicación / Estado Reactivo (Feature Signal Stores)"]
        GlobalFilter["GlobalFilterStore\n(drawFilter: ALL/DIA/NOCHE sincronizado con URL)"]
        Facades["Feature Stores (rxResource + computed)\nRecentDaysStore | NumberHistoryStore | ConsecutiveStore | CalendarStore"]
    end

    subgraph Domain["Capa de Dominio (Pura - Cero Dependencias Angular/HTTP)"]
        Models["Modelos de Dominio Inmutables\nThermalStatus, DigitBehavior, TransitionMatrix, ConsecutivePattern"]
        Ports["Puertos (Abstract Repositories)\nPick3AnalyticsRepository | Pick3AdminRepository"]
    end

    subgraph Infra["Capa de Infraestructura / Datos"]
        HttpRepo["Pick3HttpRepository (HttpClient)"]
        Mappers["Anti-Corruption Mappers\n(Normaliza beforeNumber=100->'00', fechas seguras, porcentajes)"]
        Interceptors["Functional Interceptors\nErrorInterceptor | CacheInterceptor | LoadingInterceptor"]
    end

    Backend[("NestJS API (pick3-nest)\nPostgreSQL: tb_pick3 & tb_pick3_history")]

    Shell --> GlobalFilter
    Pages --> Widgets
    Pages --> Facades
    Facades --> GlobalFilter
    Facades --> Ports
    Ports -. "Implementado por" .-> HttpRepo
    HttpRepo --> Mappers
    Mappers --> Models
    HttpRepo --> Interceptors
    Interceptors --> Backend
```

### 4.2 Estructura de Directorios Profesional

```text
pick3-sakai-web/
├── proxy.conf.json                         # Proxy dev /api -> http://localhost:3000
├── angular.json
├── tailwind.config.js                      # Integrado con tailwindcss-primeui
└── src/
    ├── environments/
    │   ├── environment.ts
    │   └── environment.development.ts
    └── app/
        ├── app.config.ts                   # Zoneless, Router(withComponentInputBinding), HttpClient, PrimeNG Aura
        ├── app.routes.ts                   # Lazy loading por feature
        │
        ├── layout/                         # Nucleo oficial Sakai - PrimeNG adaptado
        │   ├── component/
        │   │   ├── app.layout.ts
        │   │   ├── app.topbar.ts           # + Selector Global Turno (Todos/Dia/Noche) + Quick Search 00-99
        │   │   ├── app.sidebar.ts
        │   │   ├── app.menu.ts             # Navegacion orientada a Inteligencia Pick3
        │   │   └── app.footer.ts
        │   └── service/
        │       └── layout.service.ts       # Dark Mode, paleta primaria y estado del shell
        │
        ├── core/                           # Singletons transversales
        │   ├── config/
        │   │   └── api-endpoints.const.ts  # Rutas canonicas hacia pick3-nest
        │   ├── http/
        │   │   ├── api-error.interceptor.ts
        │   │   └── get-cache.interceptor.ts # Cache en memoria con TTL e invalidacion al registrar sorteo
        │   └── state/
        │       └── global-context.store.ts # Turno global (ALL | DIA | NOCHE) + persistencia localStorage/URL
        │
        ├── domain/                         # Reglas y contratos puros del negocio Pick3
        │   ├── models/
        │   │   ├── draw.model.ts
        │   │   ├── recent-behavior.model.ts
        │   │   ├── number-history.model.ts
        │   │   ├── consecutive-analysis.model.ts
        │   │   └── temporal-summary.model.ts
        │   └── repositories/
        │       └── pick3-analytics.repository.ts # Clase abstracta (Token DI sin acoplamiento)
        │
        ├── infrastructure/                 # Adaptadores HTTP y Anti-Corruption Layer
        │   ├── dto/                        # Espejo exacto de interfaces de pick3-nest
        │   │   ├── recent-days-response.dto.ts
        │   │   ├── number-history-response.dto.ts
        │   │   ├── consecutive-response.dto.ts
        │   │   ├── day-summary-response.dto.ts
        │   │   ├── date-summary-response.dto.ts
        │   │   └── create-draw-request.dto.ts
        │   ├── mappers/
        │   │   └── pick3-analytics.mapper.ts # Saneamiento (ej. 100 -> '00', fechas sin shift UTC)
        │   └── repositories/
        │       └── http-pick3-analytics.repository.ts
        │
        ├── shared/                         # Design System especifico de Loteria / Analitica
        │   ├── ui/
        │   │   ├── lottery-ball/           # Esfera visual 3D/flat para centena, decena, unidad y fireball
        │   │   ├── thermal-badge/          # Tag semantico HOT (rojo), WARM (ambar), COLD (azul) accesible
        │   │   ├── transition-heatmap/     # Matriz 10x10 interactiva (00-99) con click-to-drilldown
        │   │   ├── kpi-stat-card/          # Card estilo Sakai con icono, valor, subtexto y skeleton
        │   │   ├── draw-shift-badge/       # Badge Sol (Dia) / Luna (Noche)
        │   │   └── empty-or-error-state/   # Estados vacios y reintento uniforme
        │   └── pipes/
        │       ├── pad-two-digits.pipe.ts  # 5 -> '05'
        │       └── safe-draw-date.pipe.ts  # Formateo inmune a desfase UTC
        │
        └── features/                       # Modulos funcionales Lazy-Loaded
            ├── dashboard-recent/           # /dashboard -> GET /pick3/summary/recent-days
            ├── number-explorer/            # /explorer/:number -> GET /pick3/history/:number
            ├── consecutive-lab/            # /consecutive -> GET /pick3/consecutive
            ├── weekday-analytics/          # /temporal/weekday -> GET /pick3/summary/day/:day
            ├── calendar-efemerides/        # /temporal/calendar -> GET /pick3/summary/date
            └── draws-operations/           # /operations -> POST /pick3/draw & GET /pick3/get-from-api
```

---

## 5. Diseño Detallado de Vistas y Experiencia de Usuario (Sakai + PrimeNG)

### 5.1 Personalización del Shell de Sakai (`AppTopbar` + `AppMenu`)

1. **Barra Superior Inteligente (`AppTopbar`):**
   - **Buscador Rápido de Terminal (`p-iconfield` + `p-inputtext`):** Permite escribir cualquier número (`0`–`999`) desde cualquier pantalla y al presionar `Enter` navega directamente a `/explorer/63` (normalizado a 2 dígitos).
   - **Selector Global de Turno (`p-selectbutton`):** `[Todos | ☀️ Día | 🌙 Noche]`. Al cambiarlo, actualiza `GlobalContextStore.drawFilter()`, refrescando reactivamente el Dashboard, Día de Semana y Efemérides.
   - **Toggle Dark / Light Mode & Tema Sakai:** Conserva el selector de superficie/color primario de Sakai (`Aura Emerald / Indigo`) ideal para sesiones largas de análisis numérico.

2. **Estructura del Menú Lateral (`AppMenu`):**
   - **INTELIGENCIA RECIENTE**
     - `Dashboard Térmico` (`/dashboard`) — Icono `pi pi-chart-bar`
   - **EXPLORACIÓN PREDICTIVA**
     - `Perfil de Número (00-99)` (`/explorer`) — Icono `pi pi-compass`
     - `Laboratorio de Consecutivos` (`/consecutive`) — Icono `pi pi-arrow-right-arrow-left`
   - **PATRONES TEMPORALES**
     - `Comportamiento por Día` (`/temporal/weekday`) — Icono `pi pi-calendar`
     - `Efemérides (Mes / Día)` (`/temporal/calendar`) — Icono `pi pi-calendar-clock`
   - **OPERACIONES**
     - `Registro y Sincronización` (`/operations`) — Icono `pi pi-database`

---

### 5.2 Módulo 1: Dashboard Ejecutivo y Monitor Térmico (`/dashboard`)
**Fuente:** `GET /pick3/summary/recent-days?days={7..180}&draw={all|dia|noche}`

- **Barra de Control Superior:**
  - Presets rápidos con `p-selectbutton`: `7D`, `15D`, `30D`, `60D`, `90D`, `180D` + `p-slider` o `p-inputnumber` (validado estrictamente en rango `7..180` igual que `normalizeRecentDays` en NestJS).
- **Fila 1 — 4 Tarjetas KPI estilo Sakai (`KpiStatCard`):**
  1. **Sorteos Analizados:** `totalDraws` + rango `startDate → endDate` (`daysFound` días con datos).
  2. **Número Líder del Período:** `mostFrequentNumber.number` (con `count` salidas y `percentage%`).
  3. **Decena Caliente vs Fría:** `decenas.mostFrequent` (`HOT` 🔥) vs `decenas.leastFrequent` (`COLD` ❄️).
  4. **Índice de Dobles (Gemelos):** `doubles.total` salidas (`doubles.percentage%`) con chips de los dobles salidos (`00`, `22`, `77`...).
- **Fila 2 — Tablero Térmico de Dígitos 0–9 (`p-tabs`: Pestaña *Decenas* | Pestaña *Unidades*):**
  - Grilla de 10 tarjetas interactivas (`0` al `9`) alimentadas por `digitsDetail`:
    - Indicador semántico `status`: `HOT` (`severity="danger"`), `WARM` (`severity="warn"`), `COLD` (`severity="info"`).
    - Métrica protagonista: **Atraso actual (`drawsSinceLastSeen` tiradas sin salir)** + fecha/turno de última vista (`lastSeenDate`, `lastSeenDraw`).
    - Al expandir o hacer clic en un dígito (`p-popover` o `p-drawer`), muestra su distribución `pairs` (con qué unidades/decenas se acompaña más frecuentemente).
- **Fila 3 — Visualización Estadística (`@defer (on viewport)`):**
  - **Columna Izquierda (8 cols):** Gráfico de barras comparativo (`p-chart` tipo `bar`) con frecuencia de las 10 Decenas vs las 10 Unidades (`allDecenas` vs `allUnidades`).
  - **Columna Derecha (4 cols):** Gráfico Doughnut doble (`p-chart` tipo `doughnut`) para **Equilibrio de Paridad** (`decenas.parity` Par vs Impar y `unidades.parity` Par vs Impar).
- **Fila 4 — Línea de Tiempo Diaria (`dailyBreakdown`) y Top 10 Números:**
  - Tabla `p-table` compacta con paginación cliente mostrando cada fecha (`date`) y sus esferas `LotteryBall` del sorteo **Día** y **Noche** lado a lado, permitiendo clic directo en cualquier terminal de 2 dígitos para saltar al **Módulo 2**.

---

### 5.3 Módulo 2: Explorador Profundo de Número / Perfil Markoviano (`/explorer/:number`)
**Fuente:** `GET /pick3/history/:number`

- **Selector Maestro:** Teclado matricial rápido `00`–`99` colapsable o buscador con soporte de 1, 2 o 3 dígitos (ej. escribir `163` focaliza `63` mostrando que proviene de la consulta `163`).
- **Cabecera de Identidad del Terminal:**
  - Esferas grandes `Decena` + `Unidad`, **Apariciones Históricas (`totalOccurrences`)**, **Última Fecha (`lastDate`)**, **Último Predecesor (`beforeNumber` saneado)** y **Último Sucesor (`lastNumber` saneado)** con navegación clicable entre ellos.
- **Panel Dual Simétrico ("¿Qué sale DESPUÉS?" vs "¿Qué salió ANTES?"):**
  - Dos columnas o pestañas comparativas para `nextSummary` y `beforeSummary`:
    - Tarjetas resumen: Número más probable, Decena más probable y Unidad más probable con `%` sobre `totalTransitions`.
    - Ranking Top 10 números (`p-progressbar` integrada en celdas para lectura visual instantánea de peso porcentual).
    - Gráfico Radar o Barras Horizontales para distribución de Decenas (`0–9`) y Unidades (`0–9`).
- **Matriz Heatmap 10x10 de Transición (`allCounts`):**
  - Cuadrícula `10 filas (Decenas 0-9) x 10 columnas (Unidades 0-9)` coloreada por intensidad según `nextSummary.allCounts['00'..'99']`. Permite detectar visualmente "zonas calientes" completas tras la salida del número consultado. Al hacer clic en cualquier celda `XY`, navega a `/consecutive?first={actual}&second={XY}`.
- **Tabla `recentDraws`:** Últimas 10 salidas históricas en `tb_pick3` mostrando `fijo` (3 dígitos), `centena`, `corrido`, `dia`, `draw` y `fecha`.

---

### 5.4 Módulo 3: Laboratorio de Secuencias Consecutivas (`/consecutive`)
**Fuente:** `GET /pick3/consecutive?first=X&second=Y`

- **Constructor Visual de Secuencia ($D_1 \rightarrow D_2 \rightarrow \text{?}$):**
  - Dos selectores numéricos estilizados como bolas de sorteo (`Primer Sorteo` $\rightarrow$ `Segundo Sorteo`) + botón **"Invertir ($D_2 \rightarrow D_1$)"** + botón **"Analizar Pronóstico $D_3$"**.
  - Sincronizado con Query Params (`?first=98&second=68`) para compartir análisis por enlace.
- **Vista Comparativa Tri-Dimensional (`p-tabs`):**
  1. **Secuencia Exacta de Números (`numberSummary`, ej. `98 → 68`):**
     - Muestra `totalOccurrences` y cuántas tuvieron tercer sorteo consecutivo (`totalWithNextDraw`).
     - Podio de predicción para $D_3$: `mostFrequentNextNumber`, `mostFrequentNextDecena`, `mostFrequentNextUnidad`.
     - **Historial Encadenado de Ocurrencias (`occurrences`):** Renderizado con `p-timeline` o tarjetas de 3 pasos `[Sorteo 1: fecha/turno/fijo] ➔ [Sorteo 2: fecha/turno/fijo] ➔ [Sorteo 3 Resultante: resaltado en verde o "Pendiente" si es el último sorteo registrado]`.
  2. **Transición de Decenas (`decenaSummary`, ej. `Decena 9 → Decena 6`):**
     - Crucial cuando la secuencia exacta de 2 dígitos tiene pocas muestras históricas: ofrece alta significancia estadística sobre qué decena y unidad tienden a seguir en $D_3$.
  3. **Transición de Unidades (`unidadSummary`, ej. `Unidad 8 → Unidad 8`):**
     - Distribución completa de unidades, decenas y top 10 números posteriores, más las 10 ocurrencias más recientes (`recentOccurrences`).

---

### 5.5 Módulo 4: Analítica por Día de la Semana (`/temporal/weekday`)
**Fuente:** `GET /pick3/summary/day/:day?draw={all|dia|noche}`

- **Barra de Días (`p-selectbutton`):** `[Lunes | Martes | Miércoles | Jueves | Viernes | Sábado | Domingo]` (preselecciona automáticamente el día actual de la semana al abrir la vista, ideal para consulta operativa del día).
- **Resumen Ejecutivo del Día:** Total de sorteos históricos analizados en ese día (`totalDraws`), Número Rey, Decena Líder y Unidad Líder.
- **Visualizaciones:**
  - Podio y tabla `topNumbers` (Top 10 terminales históricos de ese día).
  - Gráficos gemelos para `allDecenas` y `allUnidades` resaltando el `topDecenas` (Top 5) y `topUnidades` (Top 5).
  - Historial de las últimas 10 tiradas ocurridas en ese día (`recentDraws`).

---

### 5.6 Módulo 5: Analítica Estacional y Efemérides (`/temporal/calendar`)
**Fuente:** `GET /pick3/summary/date?mes={1..12}&dia={1..31}&draw={all|dia|noche}`

- **Selector de Modo Inteligente (`queryType`):**
  1. **Efeméride Exacta (`MONTH_AND_DAY`):** "¿Qué suele salir un **18 de Diciembre** a lo largo de la historia?" (Botón rápido *"Hoy en la Historia"*).
  2. **Comportamiento Mensual (`MONTH_ONLY`):** Estadísticas globales de un mes completo (Enero–Diciembre).
  3. **Día del Mes (`DAY_ONLY`):** Estadísticas de todos los días `N` (ej. todos los días `15` o `31` de cualquier mes).
- **Validación Reactiva Preventiva:** El selector de día ajusta su máximo dinámicamente según el mes elegido (`29` para Febrero, `30` para Abril/Junio/Septiembre/Noviembre, `31` para el resto), evitando errores `400 BadRequestException` del servidor.
- **Panel de Resultados Reutilizable:** Reutiliza exactamente los mismos Dumb Components de rankings y distribuciones del Módulo 4 (cumpliendo DRY al 100%).

---

### 5.7 Módulo 6: Operaciones, Registro Manual y Sincronización (`/operations`)
**Fuentes:** `POST /pick3/draw` y `GET /pick3/get-from-api`

- **Formulario Reactivo Tipado (`CreateDrawForm`):**
  - `drawDate`: `p-datepicker` (formato `YYYY-MM-DD`).
  - `drawType`: `p-selectbutton` (`MIDDAY` / `EVENING`).
  - `number`: `p-inputotp` de 3 dígitos numéricos (`000`–`999`) para entrada rápida libre de errores de formato.
  - `fireball`: `p-inputnumber` opcional (`0`–`9`).
  - Manejo elegante de errores con `p-toast`: captura específica del conflicto `400` (`"El sorteo para esa fecha y turno ya está registrado."`) e invalidación automática del `GetCacheInterceptor` tras éxito.
- **Panel de Sincronización Externa:**
  - Botón con confirmación (`p-confirmdialog`) para disparar `GET /pick3/get-from-api`, informando al operador que el proceso se ejecuta de forma asíncrona con control de *rate-limit* en el servidor NestJS.

---

## 6. Patrones de Código y Contratos de Implementación (Referencia Senior)

### 6.1 Configuración Bootstrap Moderna (`app.config.ts`)

```typescript
import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { providePrimeNG } from 'primeng/config';
import Aura from '@primeuix/themes/aura';

import { appRoutes } from './app.routes';
import { apiErrorInterceptor } from './core/http/api-error.interceptor';
import { getCacheInterceptor } from './core/http/get-cache.interceptor';
import { Pick3AnalyticsRepository } from './domain/repositories/pick3-analytics.repository';
import { HttpPick3AnalyticsRepository } from './infrastructure/repositories/http-pick3-analytics.repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(
      appRoutes,
      withComponentInputBinding(),
      withViewTransitions(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })
    ),
    provideHttpClient(
      withFetch(),
      withInterceptors([getCacheInterceptor, apiErrorInterceptor])
    ),
    provideAnimationsAsync(),
    providePrimeNG({
      ripple: true,
      theme: {
        preset: Aura,
        options: {
          darkModeSelector: '.app-dark',
          cssLayer: {
            name: 'primeng',
            order: 'tailwind-base, primeng, tailwind-utilities'
          }
        }
      }
    }),
    { provide: Pick3AnalyticsRepository, useClass: HttpPick3AnalyticsRepository }
  ]
};
```

### 6.2 Anti-Corruption Mapper (Saneamiento de Reglas del Backend)

```typescript
// src/app/infrastructure/mappers/pick3-analytics.mapper.ts
import { NumberHistoryResponseDto } from '../dto/number-history-response.dto';
import { NumberHistoryProfile } from '../../domain/models/number-history.model';

export class Pick3AnalyticsMapper {
  /**
   * Normaliza enteros de terminal devueltos por tb_pick3_history.
   * Corrige la regla del backend donde beforeNumber === 0 llega como 100.
   */
  static normalizeTerminalNumber(raw: number | null | undefined): string | null {
    if (raw === null || raw === undefined) return null;
    const normalized = raw === 100 ? 0 : raw;
    return String(normalized).padStart(2, '0');
  }

  static toNumberHistoryDomain(dto: NumberHistoryResponseDto): NumberHistoryProfile {
    return {
      queriedInput: dto.queriedInput,
      terminal: dto.number.padStart(2, '0'),
      decena: dto.decena,
      unidad: dto.unidad,
      totalOccurrences: dto.totalOccurrences,
      lastSeenIsoDate: dto.lastDate,
      lastFollowingTerminal: this.normalizeTerminalNumber(dto.lastNumber),
      lastPrecedingTerminal: this.normalizeTerminalNumber(dto.beforeNumber),
      nextTransitions: dto.nextSummary,
      previousTransitions: dto.beforeSummary,
      recentDraws: dto.recentDraws
    };
  }
}
```

### 6.3 Gestión de Estado Reactiva con `rxResource` y `Signals`

```typescript
// src/app/features/dashboard-recent/state/recent-days.store.ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { GlobalContextStore } from '../../../core/state/global-context.store';

@Injectable()
export class RecentDaysStore {
  private readonly repository = inject(Pick3AnalyticsRepository);
  private readonly globalContext = inject(GlobalContextStore);

  // Estado local del filtro de ventana temporal (7 a 180 dias)
  readonly daysWindow = signal<number>(15);

  // Recurso reactivo: cancela peticiones en vuelo si cambia daysWindow o drawFilter
  readonly summaryResource = rxResource({
    request: () => ({
      days: this.daysWindow(),
      draw: this.globalContext.drawFilter()
    }),
    loader: ({ request }) =>
      this.repository.getRecentDaysSummary(request.days, request.draw)
  });

  // Selectores derivados (computed) listos para templates OnPush
  readonly data = computed(() => this.summaryResource.value() ?? null);
  readonly isLoading = this.summaryResource.isLoading;
  readonly error = this.summaryResource.error;

  readonly hotDecenas = computed(() =>
    this.data()?.decenas.digitsDetail.filter((d) => d.status === 'HOT') ?? []
  );

  readonly coldUnidades = computed(() =>
    this.data()?.unidades.digitsDetail
      .filter((u) => u.status === 'COLD')
      .sort((a, b) => b.drawsSinceLastSeen - a.drawsSinceLastSeen) ?? []
  );

  setDaysWindow(days: number): void {
    const clamped = Math.min(180, Math.max(7, Math.trunc(days)));
    this.daysWindow.set(clamped);
  }
}
```

---

## 7. Rendimiento, Accesibilidad, Seguridad y Calidad

1. **Performance & Bundle Budgets:**
   - **Lazy Loading total** por ruta (`loadComponent`) y carga diferida con `@defer (on viewport; prefetch on idle)` para componentes `p-chart` (evitando cargar `Chart.js` en el bundle crítico inicial).
   - **Caché HTTP Inteligente (`getCacheInterceptor`):** Las consultas analíticas (`GET /pick3/history/63`, `GET /pick3/summary/day/lunes`) son deterministas entre sorteos. Se cachean en memoria (`Map` con clave URL + TTL de 5 minutos) con invalidación inmediata al ejecutar `POST /pick3/draw` o botón manual *"Refrescar Datos"*.
   - **Zoneless Change Detection:** Cero sobrecarga de `zone.js`; renderizados quirúrgicos exclusivamente cuando muta un `Signal`.
2. **Accesibilidad (WCAG 2.1 Nivel AA):**
   - Los estados térmicos (`HOT`, `WARM`, `COLD`) nunca dependen únicamente del color: combinan **etiqueta textual + icono (`pi-bolt`, `pi-sun`, `pi-snowflake`) + contraste verificado** en temas Light y Dark de Sakai.
   - Navegación completa por teclado (`Tab`, `ArrowKeys`, `Enter`) en la matriz Heatmap 10x10 y selectores de números.
3. **Seguridad Frontend:**
   - Tipado y validación estricta de parámetros de ruta (`00`–`99`, rango `7`–`180`) antes de emitir llamadas HTTP.
   - Sin interpolación HTML insegura (`innerHTML` prohibido); configuración de encabezados CSP en el servidor Nginx de despliegue.

---

## 8. Roadmap de Implementación por Fases (Sprints Técnicos)

```mermaid
flowchart LR
    F0["Fase 0\nAlineación Backend\n(CORS + ValidationPipe)"] --> F1["Fase 1\nBootstrap Sakai +\nClean Architecture Core"]
    F1 --> F2["Fase 2\nDesign System Pick3 +\nDashboard Térmico"]
    F2 --> F3["Fase 3\nExplorador Markoviano +\nHeatmap 10x10"]
    F3 --> F4["Fase 4\nLaboratorio Consecutivos +\nMódulos Temporales"]
    F4 --> F5["Fase 5\nOperaciones, Testing\nVitest/Playwright & Build"]
```

### Fase 0: Preparación e Integración con `pick3-nest` (0.5 días)
- Habilitar `app.enableCors()` y `ValidationPipe` global en `pick3-nest/src/main.ts`.
- Configurar `proxy.conf.json` en el proyecto Angular para redirigir `/api/pick3/*` a `http://localhost:3000/pick3/*`.

### Fase 1: Fundación Angular + Plantilla Sakai Limpia (1.5 días)
- Inicializar proyecto basado en **Sakai - PrimeNG** última versión estable, eliminando páginas demo innecesarias (`crud`, `uikit` de muestra) y conservando intacto el motor de `layout/` (`AppLayout`, `LayoutService`, Dark Mode, Tailwind + `@primeuix/themes`).
- Configurar TypeScript estricto, ESLint, Prettier, Zoneless, `GlobalContextStore` (filtro de turno global en Topbar + buscador rápido de terminal) e infraestructura HTTP (`Pick3AnalyticsRepository`, interceptores de caché y errores).

### Fase 2: Kit Visual Pick3 & Dashboard de Comportamiento Reciente (2 días)
- Construir `shared/ui`: `LotteryBallComponent`, `ThermalBadgeComponent`, `DrawShiftBadgeComponent`, `KpiStatCardComponent` y skeletons de carga.
- Implementar **Módulo 1 (`/dashboard`)** consumiendo `GET /pick3/summary/recent-days` con tarjetas térmicas 0–9, atrasos, afinidad de pares, gráficos de paridad, dobles y línea de tiempo `dailyBreakdown`.

### Fase 3: Explorador de Número y Matriz Heatmap 10x10 (2 días)
- Implementar `Pick3AnalyticsMapper` con tests unitarios en **Vitest** (incluyendo normalización `100 -> '00'` y padding de 2 dígitos).
- Construir **Módulo 2 (`/explorer/:number`)** consumiendo `GET /pick3/history/:number`, con comparativa `Antes vs Después`, `TransitionHeatmapComponent` 10x10 interactivo y tabla de últimas apariciones.

### Fase 4: Laboratorio de Consecutivos y Analítica Temporal (2 días)
- Construir **Módulo 3 (`/consecutive`)** con flujo encadenado de 3 sorteos ($D_1 \rightarrow D_2 \rightarrow D_3$) y pestañas `Número | Decena | Unidad`.
- Construir **Módulo 4 (`/temporal/weekday`)** y **Módulo 5 (`/temporal/calendar`)** reutilizando componentes presentacionales de rankings y validación dinámica de calendario.

### Fase 5: Operaciones, QA Automatizado y Empaquetado Productivo (1.5 días)
- Construir **Módulo 6 (`/operations`)** (`POST /pick3/draw` con `p-inputotp` + panel de sincronización `GET /pick3/get-from-api`).
- Ejecutar suite de pruebas unitarias (**Vitest**) y pruebas E2E (**Playwright**) sobre navegación drill-down (`Dashboard -> Número -> Consecutivo`).
- Optimizar budgets de producción (`ng build --configuration production`) y preparar `Dockerfile` multi-stage con Nginx.

---

## 9. Mejoras Opcionales Sugeridas para `pick3-nest` (Evolución Backend-Frontend)

Para llevar la plataforma al siguiente nivel en iteraciones posteriores, se recomienda valorar en el backend:
1. **Unificar `POST /pick3/draw` con `tb_pick3` y `makeHistory`:** De modo que un sorteo ingresado manualmente desde Angular actualice en el acto todos los tableros estadísticos sin depender únicamente del scraper externo.
2. **Endpoint de Estado de Sincronización (`GET /pick3/sync-status`):** Reemplazar el `setTimeout` suelto de `/pick3/get-from-api` por un estado observable (o Server-Sent Events `@Sse`) para mostrar una barra de progreso real en Sakai durante cargas históricas masivas.
3. **Documentación OpenAPI (`@nestjs/swagger`):** Exponer `/api/docs` permitiría autogenerar o validar en CI los DTOs de `src/app/infrastructure/dto/` garantizando cero deriva de contratos entre NestJS y Angular.
