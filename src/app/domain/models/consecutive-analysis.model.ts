import { Draw } from './draw.model';
import { TransitionEntry } from './transition-entry.model';

export interface ConsecutivePattern {
  sequence: string;
  totalOccurrences: number;
  totalWithNextDraw: number;
  mostFrequentNextNumber: TransitionEntry;
  mostFrequentNextDecena: TransitionEntry;
  mostFrequentNextUnidad: TransitionEntry;
  occurrences: Array<{
    draw1: Draw;
    draw2: Draw;
    draw3?: Draw;
    status: 'complete' | 'pending';
  }>;
}

export interface ConsecutiveAnalysis {
  numberSummary: ConsecutivePattern;
  decenaSummary: ConsecutivePattern;
  unidadSummary: ConsecutivePattern;
}
