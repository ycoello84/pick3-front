export interface RecentDaysResponseDto {
  totalDraws: number;
  startDate: string;
  endDate: string;
  daysFound: number;
  drawFilter: string;
  mostFrequentNumber: { number: string; count: number; percentage: number };
  decenas: {
    mostFrequent: { number: string; count: number; percentage: number };
    leastFrequent: { number: string; count: number; percentage: number };
    digitsDetail: Array<{
      digit: number;
      status: string;
      frequency: number;
      drawsSinceLastSeen: number;
      lastSeenDate: string | null;
      lastSeenDraw: string | null;
      pairs: { terminal: string; count: number }[];
    }>;
    parity: { even: number; odd: number; percentage: number };
    allDecenas: { decena: number; count: number }[];
  };
  unidades: {
    mostFrequent: { number: string; count: number; percentage: number };
    leastFrequent: { number: string; count: number; percentage: number };
    digitsDetail: Array<{
      digit: number;
      status: string;
      frequency: number;
      drawsSinceLastSeen: number;
      lastSeenDate: string | null;
      lastSeenDraw: string | null;
      pairs: { terminal: string; count: number }[];
    }>;
    parity: { even: number; odd: number; percentage: number };
    allUnidades: { unidad: number; count: number }[];
  };
  doubles: { total: number; percentage: number; terminals: string[] };
  top10Numbers: { number: string; count: number; percentage: number }[];
  dailyBreakdown: Array<{
    date: string;
    dia?: any;
    noche?: any;
  }>;
}

export interface NumberHistoryResponseDto {
  queriedInput: string;
  number: string;
  decena: number;
  unidad: number;
  totalOccurrences: number;
  lastDate: string | null;
  lastNumber: number | null;
  beforeNumber: number | null;
  nextSummary: TransitionSummaryDto;
  beforeSummary: TransitionSummaryDto;
  recentDraws: NumberHistoryDrawDto[];
}

export interface TransitionSummaryDto {
  totalTransitions: number;
  mostFrequentNumber: TransitionEntryDto | null;
  mostFrequentDecena: TransitionEntryDto | null;
  mostFrequentUnidad: TransitionEntryDto | null;
  topNumbers: TransitionEntryDto[];
  topDecenas: TransitionEntryDto[];
  topUnidades: TransitionEntryDto[];
  allCounts: Record<string, number>;
}

export interface TransitionEntryDto {
  value: string;
  count: number;
  percentage: number;
}

export interface NumberHistoryDrawDto {
  id: number;
  fecha: string;
  dia?: string;
  draw: string;
  fijo: string;
  centena?: number;
  decena?: number;
  unidad?: number;
  corrido?: string;
}

export interface DrawsSnapshotDrawDto {
    id: number;
    draw: string;
    fijo: string;
    number2Digits?: string;
    fecha?: string;
}

/** DTO minimo del resumen de dias recientes: solo lo que usa getDrawsSnapshot. */
export interface DrawsSnapshotResponseDto {
    dailyBreakdown: Array<{
        date: string;
        draws: DrawsSnapshotDrawDto[];
    }>;
    recentDraws?: DrawsSnapshotDrawDto[];
}

export interface DaySummaryResponseDto {
  day: string;
  totalDraws: number;
  topNumbers: { terminal: string; count: number; percentage: number }[];
  topDecenas: { terminal: string; count: number; percentage: number }[];
  topUnidades: { terminal: string; count: number; percentage: number }[];
  allDecenas: { decena: number; count: number }[];
  allUnidades: { unidad: number; count: number }[];
  recentDraws: Array<{
    id: number;
    drawDate: string;
    drawType: string;
    number: string;
    centena: number;
    decena: number;
    unidad: number;
    fireball?: number;
    createdAt: string;
  }>;
}

export interface DateSummaryResponseDto {
  queryType: string;
  mes: number;
  dia: number;
  totalDraws: number;
  topNumbers: { terminal: string; count: number; percentage: number }[];
  topDecenas: { terminal: string; count: number; percentage: number }[];
  topUnidades: { terminal: string; count: number; percentage: number }[];
  allDecenas: { decena: number; count: number }[];
  allUnidades: { unidad: number; count: number }[];
  recentDraws: Array<{
    id: number;
    drawDate: string;
    drawType: string;
    number: string;
    centena: number;
    decena: number;
    unidad: number;
    fireball?: number;
    createdAt: string;
  }>;
}

export interface CreateDrawRequestDto {
  drawDate: string;
  drawType: 'MIDDAY' | 'EVENING';
  number: string;
  fireball?: number;
}

export interface CreateDrawResponseDto {
  id: number;
  drawDate: string;
  drawType: string;
  number: string;
  centena: number;
  decena: number;
  unidad: number;
  fireball?: number;
  createdAt: string;
}

/* ---------- GET /pick3/consecutive/:first/:second ---------- */

export interface RankingItemDto {
  value: string;
  count: number;
  percentage: number;
}

/** Sorteo tal como lo serializa el backend dentro de una ocurrencia consecutiva. */
export interface ConsecutiveDrawDto {
  id: number;
  /** 'YYYY-MM-DD' (columna date) o ISO completo, según el driver. */
  fecha: string;
  dia: string;
  /** 'Dia' | 'Noche' (puede llegar con acento). */
  draw: string;
  fijo: string;
  number2Digits: string;
  centena: number;
  decena: number;
  unidad: number;
}

export interface ConsecutiveOccurrenceDto {
  firstDraw: ConsecutiveDrawDto;
  secondDraw: ConsecutiveDrawDto;
  nextDraw: ConsecutiveDrawDto | null;
  /** true solo si el segundo sorteo es el último registrado (D3 aún no se juega). */
  isPending?: boolean;
}

interface ConsecutivePatternBaseDto {
  sequence: string;
  totalOccurrences: number;
  totalWithNextDraw: number;
  mostFrequentNextNumber: RankingItemDto | null;
  mostFrequentNextDecena: RankingItemDto | null;
  mostFrequentNextUnidad: RankingItemDto | null;
  topNumbers: RankingItemDto[];
}

export interface ConsecutiveNumberSummaryDto extends ConsecutivePatternBaseDto {
  allDecenas: RankingItemDto[];
  allUnidades: RankingItemDto[];
  /** Orden: más reciente primero. */
  occurrences: ConsecutiveOccurrenceDto[];
}

export interface ConsecutiveDigitSummaryDto extends ConsecutivePatternBaseDto {
  topDecenas: RankingItemDto[];
  topUnidades: RankingItemDto[];
  /** Últimas 10, más reciente primero. */
  recentOccurrences: ConsecutiveOccurrenceDto[];
}

export interface ConvergentCandidateDto {
  terminal: string;
  decena: string;
  unidad: string;
  decenaPercentage: number;
  unidadPercentage: number;
  exactPercentage: number;
  score: number;
  isTripleMatch: boolean;
}

export type SampleConfidenceDto = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

export interface ConsecutiveResponseDto {
  query: {
    firstInput?: string;
    secondInput?: string;
    firstNumber: string;
    secondNumber: string;
    targetDraw: 'all' | 'dia' | 'noche';
  };
  sampleConfidence: { number: SampleConfidenceDto; decena: SampleConfidenceDto; unidad: SampleConfidenceDto };
  decisionInsights: { candidates: ConvergentCandidateDto[]; isActiveInLatestDraw: boolean };
  numberSummary: ConsecutiveNumberSummaryDto;
  decenaSummary: ConsecutiveDigitSummaryDto;
  unidadSummary: ConsecutiveDigitSummaryDto;
}

/* ---------- Sincronización: POST /pick3/sync, GET /pick3/sync/status, SSE ---------- */

export type SyncJobStateDto = 'IDLE' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';

export interface SyncDrawSnapshotDto {
  id: number;
  fecha: string;
  dia: string;
  draw: 'Dia' | 'Noche';
  fijo: string;
  number2Digits: string;
  decena: number;
  unidad: number;
}

export interface DecisionContextDto {
  penultimateDraw: SyncDrawSnapshotDto | null;
  latestDraw: SyncDrawSnapshotDto | null;
  areStrictlyConsecutive: boolean;
  expectedNextTurn: { expectedDate: string; expectedDraw: 'Dia' | 'Noche' } | null;
}

export interface SyncExecutionResultDto {
  syncId: string;
  state: SyncJobStateDto;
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
  decisionContext: DecisionContextDto;
}

export interface SyncProgressEventDto {
  state: SyncJobStateDto;
  percentage: number;
  message: string;
  currentBatch: number;
  totalBatches: number;
  insertedNew: number;
  skippedExisting: number;
  result?: SyncExecutionResultDto;
}

export interface SyncStatusResponseDto {
  state: SyncJobStateDto;
  progress: SyncProgressEventDto | null;
  lastResult: SyncExecutionResultDto | null;
  decisionContext: DecisionContextDto;
}
