import { DrawShift } from './consecutive-analysis.model';

export type SyncJobState = 'IDLE' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';

/** Un sorteo real guardado en la base de datos. */
export interface DecisionDraw {
  id: number;
  /** 'YYYY-MM-DD'. */
  date: string;
  /** Nombre del día ('Martes'). */
  dayName: string;
  shift: DrawShift;
  /** Fijo de 3 dígitos. */
  number: string;
  /** Terminal de 2 dígitos. */
  terminal: string;
}

/**
 * Las dos últimas tiradas reales (D1 → D2) y el turno que se juega a continuación (D3):
 * es el par que conviene analizar en el laboratorio de consecutivos.
 */
export interface DecisionContext {
  penultimate: DecisionDraw | null;
  latest: DecisionDraw | null;
  /** D1 y D2 son contiguos: no falta ningún sorteo entre ambos. */
  areStrictlyConsecutive: boolean;
  expectedNext: { date: string; shift: DrawShift } | null;
}

export interface SyncResult {
  syncId: string;
  state: SyncJobState;
  mode: 'INCREMENTAL' | 'CUSTOM_RANGE';
  durationMs: number;
  range: { from: string; to: string };
  fetched: number;
  insertedNew: number;
  skippedExisting: number;
  batchesFailed: number;
  errors: string[];
  decisionContext: DecisionContext;
}

export interface SyncProgress {
  state: SyncJobState;
  /** 0-100 */
  percentage: number;
  message: string;
  insertedNew: number;
  skippedExisting: number;
}

export interface SyncStatusInfo {
  state: SyncJobState;
  progress: SyncProgress | null;
  lastResult: SyncResult | null;
  decisionContext: DecisionContext;
}
