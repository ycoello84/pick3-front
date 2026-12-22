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

export interface ConsecutiveResponseDto {
  numberSummary: {
    sequence: string;
    totalOccurrences: number;
    totalWithNextDraw: number;
    mostFrequentNextNumber: { terminal: string; count: number; percentage: number };
    mostFrequentNextDecena: { terminal: string; count: number; percentage: number };
    mostFrequentNextUnidad: { terminal: string; count: number; percentage: number };
    occurrences: Array<{
      draw1: any;
      draw2: any;
      draw3?: any;
      status: string;
    }>;
  };
  decenaSummary: {
    sequence: string;
    totalOccurrences: number;
    totalWithNextDraw: number;
    mostFrequentNextNumber: { terminal: string; count: number; percentage: number };
    mostFrequentNextDecena: { terminal: string; count: number; percentage: number };
    mostFrequentNextUnidad: { terminal: string; count: number; percentage: number };
    occurrences: Array<{
      draw1: any;
      draw2: any;
      draw3?: any;
      status: string;
    }>;
  };
  unidadSummary: {
    sequence: string;
    totalOccurrences: number;
    totalWithNextDraw: number;
    mostFrequentNextNumber: { terminal: string; count: number; percentage: number };
    mostFrequentNextDecena: { terminal: string; count: number; percentage: number };
    mostFrequentNextUnidad: { terminal: string; count: number; percentage: number };
    occurrences: Array<{
      draw1: any;
      draw2: any;
      draw3?: any;
      status: string;
    }>;
  };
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
