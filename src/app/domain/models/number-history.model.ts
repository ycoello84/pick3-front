import { TransitionEntry } from './transition-entry.model';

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

export interface NumberHistoryProfile {
  queriedInput: string;
  terminal: string;
  decena: number;
  unidad: number;
  totalOccurrences: number;
  lastSeenIsoDate: string | null;
  lastFollowingTerminal: string | null;
  lastPrecedingTerminal: string | null;
  nextTransitions: TransitionSummary;
  previousTransitions: TransitionSummary;
  recentDraws: HistoryDraw[];
}
