import { Draw } from './draw.model';
import { TransitionEntry } from './transition-entry.model';

export interface TransitionSummary {
  totalTransitions: number;
  mostFrequentNextNumber: TransitionEntry;
  mostFrequentNextDecena: TransitionEntry;
  mostFrequentNextUnidad: TransitionEntry;
  top10Numbers: TransitionEntry[];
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
  recentDraws: Draw[];
}
