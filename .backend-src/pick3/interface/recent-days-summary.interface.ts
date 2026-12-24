import {
  INumberRankingItem,
  IDecenaRankingItem,
  IUnidadRankingItem,
  IDaySummaryRecentDraw,
} from './day-summary.interface';

export interface IDigitDetailedBehavior {
  digit: number;
  count: number;
  percentage: number;
  drawsSinceLastSeen: number;
  lastSeenDate: string | null;
  lastSeenDraw: string | null;
  status: 'HOT' | 'WARM' | 'COLD';
  pairs: Array<{ digit: number; count: number; percentage: number }>;
}

export interface IParitySummary {
  even: number;
  odd: number;
  evenPercentage: number;
  oddPercentage: number;
}

export interface IDecenasBehaviorSummary {
  total: number;
  mostFrequent: IDecenaRankingItem | null;
  leastFrequent: IDecenaRankingItem | null;
  topDecenas: IDecenaRankingItem[];
  allDecenas: IDecenaRankingItem[];
  digitsDetail: IDigitDetailedBehavior[];
  parity: IParitySummary;
}

export interface IUnidadesBehaviorSummary {
  total: number;
  mostFrequent: IUnidadRankingItem | null;
  leastFrequent: IUnidadRankingItem | null;
  topUnidades: IUnidadRankingItem[];
  allUnidades: IUnidadRankingItem[];
  digitsDetail: IDigitDetailedBehavior[];
  parity: IParitySummary;
}

export interface IDoublesSummary {
  total: number;
  percentage: number;
  occurrences: Array<{
    number: string;
    digit: number;
    count: number;
  }>;
}

export interface IDailyBreakdownDraw {
  id?: number;
  draw: string;
  fijo: string;
  number2Digits: string;
  centena: number;
  decena: number;
  unidad: number;
}

export interface IDailyBreakdown {
  date: string;
  totalDraws: number;
  draws: IDailyBreakdownDraw[];
}

export interface IRecentDaysSummaryResponse {
  daysRequested: number;
  daysFound: number;
  startDate: string | null;
  endDate: string | null;
  drawFilter: string;
  totalDraws: number;
  decenas: IDecenasBehaviorSummary;
  unidades: IUnidadesBehaviorSummary;
  doubles: IDoublesSummary;
  topNumbers: INumberRankingItem[];
  mostFrequentNumber: INumberRankingItem | null;
  dailyBreakdown: IDailyBreakdown[];
  recentDraws: IDaySummaryRecentDraw[];
}
