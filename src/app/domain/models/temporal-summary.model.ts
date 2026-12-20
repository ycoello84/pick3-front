import { Draw } from './draw.model';
import { TransitionEntry } from './transition-entry.model';

export interface DaySummary {
  day: string;
  totalDraws: number;
  topNumbers: TransitionEntry[];
  topDecenas: TransitionEntry[];
  topUnidades: TransitionEntry[];
  allDecenas: { decena: number; count: number }[];
  allUnidades: { unidad: number; count: number }[];
  recentDraws: Draw[];
}

export interface DateSummary {
  queryType: 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY';
  mes: number;
  dia: number;
  totalDraws: number;
  topNumbers: TransitionEntry[];
  topDecenas: TransitionEntry[];
  topUnidades: TransitionEntry[];
  allDecenas: { decena: number; count: number }[];
  allUnidades: { unidad: number; count: number }[];
  recentDraws: Draw[];
}
