import {
  INumberRankingItem,
  IDecenaRankingItem,
  IUnidadRankingItem,
  IDaySummaryRecentDraw,
} from './day-summary.interface';

export interface IDateSummaryResponse {
  month: number | null;
  monthName: string | null;
  day: number | null;
  queryType: 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY';
  drawFilter: string;
  totalDraws: number;
  mostFrequentNumber: INumberRankingItem | null;
  mostFrequentDecena: IDecenaRankingItem | null;
  mostFrequentUnidad: IUnidadRankingItem | null;
  topNumbers: INumberRankingItem[];
  topDecenas: IDecenaRankingItem[];
  topUnidades: IUnidadRankingItem[];
  allDecenas: IDecenaRankingItem[];
  allUnidades: IUnidadRankingItem[];
  recentDraws: IDaySummaryRecentDraw[];
}
