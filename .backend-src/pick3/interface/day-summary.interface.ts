export interface IDayRankingItem {
  value: string;
  count: number;
  percentage: number;
}

export interface INumberRankingItem extends IDayRankingItem {
  number: string;
  decena: number;
  unidad: number;
}

export interface IDecenaRankingItem extends IDayRankingItem {
  decena: number;
}

export interface IUnidadRankingItem extends IDayRankingItem {
  unidad: number;
}

export interface IDaySummaryRecentDraw {
  id: number;
  _id: string;
  fecha: Date;
  dia: string;
  draw: string;
  fijo: string;
  number2Digits: string;
  centena: number;
  decena: number;
  unidad: number;
}

export interface IDaySummaryResponse {
  day: string;
  dayOfWeek: number;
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
