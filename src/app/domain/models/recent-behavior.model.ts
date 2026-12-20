import { Draw } from './draw.model';

export type ThermalStatus = 'HOT' | 'WARM' | 'COLD';

export interface DigitDetail {
  digit: number;
  status: ThermalStatus;
  frequency: number;
  drawsSinceLastSeen: number;
  lastSeenDate: string | null;
  lastSeenDraw: string | null;
  pairs: { terminal: string; count: number }[];
}

export interface ParityBalance {
  even: number;
  odd: number;
  percentage: number;
}

export interface DoublesInfo {
  total: number;
  percentage: number;
  terminals: string[];
}

export interface MostFrequent {
  number: string;
  count: number;
  percentage: number;
}

export interface DailyBreakdownEntry {
  date: string;
  dia?: Draw;
  noche?: Draw;
}

export interface RecentDaysSummary {
  totalDraws: number;
  startDate: string;
  endDate: string;
  daysFound: number;
  drawFilter: 'all' | 'dia' | 'noche';
  mostFrequentNumber: MostFrequent;
  decenas: {
    mostFrequent: MostFrequent;
    leastFrequent: MostFrequent;
    digitsDetail: DigitDetail[];
    parity: ParityBalance;
    allDecenas: { decena: number; count: number }[];
  };
  unidades: {
    mostFrequent: MostFrequent;
    leastFrequent: MostFrequent;
    digitsDetail: DigitDetail[];
    parity: ParityBalance;
    allUnidades: { unidad: number; count: number }[];
  };
  doubles: DoublesInfo;
  top10Numbers: { number: string; count: number; percentage: number }[];
  dailyBreakdown: DailyBreakdownEntry[];
}
