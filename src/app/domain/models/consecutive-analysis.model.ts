/** Filtro del turno en que se juega el 3.er sorteo (D3). */
export type TargetDraw = 'all' | 'dia' | 'noche';

/** Semáforo de confianza según el tamaño muestral (n = totalWithNextDraw). */
export type SampleConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

export type DrawShift = 'DIA' | 'NOCHE';

export interface RankingEntry {
  value: string;
  count: number;
  percentage: number;
}

export interface ConsecutiveDraw {
  id: number;
  /** 'YYYY-MM-DD' (nunca ISO con hora, para no desfasar el día). */
  date: string;
  shift: DrawShift;
  /** Fijo de 3 dígitos, p. ej. '168'. */
  number: string;
  /** Terminal de 2 dígitos, p. ej. '68'. */
  terminal: string;
  decena: number;
  unidad: number;
}

export interface ConsecutiveOccurrence {
  first: ConsecutiveDraw;
  second: ConsecutiveDraw;
  /** Desenlace D3; null si aún no se juega o si el filtro de turno lo excluyó. */
  next: ConsecutiveDraw | null;
  /** true solo cuando `second` es el último sorteo registrado: la secuencia en juego. */
  isPending: boolean;
}

/** Una de las tres dimensiones del análisis: número exacto, decenas o unidades. */
export interface ConsecutiveDimension {
  sequence: string;
  totalOccurrences: number;
  totalWithNextDraw: number;
  mostFrequentNumber: RankingEntry | null;
  mostFrequentDecena: RankingEntry | null;
  mostFrequentUnidad: RankingEntry | null;
  topNumbers: RankingEntry[];
  topDecenas: RankingEntry[];
  topUnidades: RankingEntry[];
  /** Más reciente primero. */
  occurrences: ConsecutiveOccurrence[];
}

export interface ConvergentCandidate {
  terminal: string;
  decena: string;
  unidad: string;
  decenaPercentage: number;
  unidadPercentage: number;
  exactPercentage: number;
  score: number;
  /** Líder en decena, líder en unidad y con antecedente como número exacto. */
  isTripleMatch: boolean;
}

export interface ConsecutiveAnalysis {
  firstNumber: string;
  secondNumber: string;
  targetDraw: TargetDraw;
  sampleConfidence: { exact: SampleConfidence; decena: SampleConfidence; unidad: SampleConfidence };
  candidates: ConvergentCandidate[];
  /** La secuencia consultada es la que está en juego ahora mismo. */
  isActiveInLatestDraw: boolean;
  exact: ConsecutiveDimension;
  decenas: ConsecutiveDimension;
  unidades: ConsecutiveDimension;
}
