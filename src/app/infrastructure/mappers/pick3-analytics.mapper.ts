import { NumberHistoryResponseDto, RecentDaysResponseDto, ConsecutiveResponseDto, DaySummaryResponseDto, DateSummaryResponseDto, CreateDrawResponseDto } from '../dto/recent-days-response.dto';
import { NumberHistoryProfile } from '../../domain/models/number-history.model';
import { RecentDaysSummary } from '../../domain/models/recent-behavior.model';
import { ConsecutiveAnalysis } from '../../domain/models/consecutive-analysis.model';
import { DaySummary } from '../../domain/models/temporal-summary.model';
import { DateSummary } from '../../domain/models/temporal-summary.model';
import { Draw } from '../../domain/models/draw.model';

export class Pick3AnalyticsMapper {
  static normalizeTerminalNumber(raw: number | null | undefined): string | null {
    if (raw === null || raw === undefined) return null;
    const normalized = raw === 100 ? 0 : raw;
    return String(normalized).padStart(2, '0');
  }

  static toNumberHistoryDomain(dto: NumberHistoryResponseDto): NumberHistoryProfile {
    return {
      queriedInput: dto.queriedInput,
      terminal: String(dto.number).padStart(2, '0'),
      decena: dto.decena,
      unidad: dto.unidad,
      totalOccurrences: dto.totalOccurrences,
      lastSeenIsoDate: dto.lastDate,
      lastFollowingTerminal: this.normalizeTerminalNumber(dto.lastNumber),
      lastPrecedingTerminal: this.normalizeTerminalNumber(dto.beforeNumber),
      nextTransitions: this.toTransitionSummary(dto.nextSummary),
      previousTransitions: this.toTransitionSummary(dto.beforeSummary),
      recentDraws: dto.recentDraws.map(this.toDraw)
    };
  }

  static toRecentDaysSummary(dto: RecentDaysResponseDto): RecentDaysSummary {
    return {
      totalDraws: dto.totalDraws,
      startDate: dto.startDate,
      endDate: dto.endDate,
      daysFound: dto.daysFound,
      drawFilter: dto.drawFilter as 'all' | 'dia' | 'noche',
      mostFrequentNumber: dto.mostFrequentNumber,
      decenas: {
        mostFrequent: dto.decenas.mostFrequent,
        leastFrequent: dto.decenas.leastFrequent,
        digitsDetail: dto.decenas.digitsDetail.map((d) => ({
          digit: d.digit,
          status: d.status as 'HOT' | 'WARM' | 'COLD',
          frequency: d.frequency,
          drawsSinceLastSeen: d.drawsSinceLastSeen,
          lastSeenDate: d.lastSeenDate,
          lastSeenDraw: d.lastSeenDraw,
          pairs: d.pairs
        })),
        parity: dto.decenas.parity,
        allDecenas: dto.decenas.allDecenas
      },
      unidades: {
        mostFrequent: dto.unidades.mostFrequent,
        leastFrequent: dto.unidades.leastFrequent,
        digitsDetail: dto.unidades.digitsDetail.map((d) => ({
          digit: d.digit,
          status: d.status as 'HOT' | 'WARM' | 'COLD',
          frequency: d.frequency,
          drawsSinceLastSeen: d.drawsSinceLastSeen,
          lastSeenDate: d.lastSeenDate,
          lastSeenDraw: d.lastSeenDraw,
          pairs: d.pairs
        })),
        parity: dto.unidades.parity,
        allUnidades: dto.unidades.allUnidades
      },
      doubles: dto.doubles,
      top10Numbers: dto.top10Numbers,
      dailyBreakdown: dto.dailyBreakdown.map((b) => ({
        date: b.date,
        dia: b.dia,
        noche: b.noche
      }))
    };
  }

  static toConsecutiveAnalysis(dto: ConsecutiveResponseDto): ConsecutiveAnalysis {
    return {
      numberSummary: this.toConsecutivePattern(dto.numberSummary),
      decenaSummary: this.toConsecutivePattern(dto.decenaSummary),
      unidadSummary: this.toConsecutivePattern(dto.unidadSummary)
    };
  }

  static toDaySummary(dto: DaySummaryResponseDto): DaySummary {
    return {
      day: dto.day,
      totalDraws: dto.totalDraws,
      topNumbers: dto.topNumbers,
      topDecenas: dto.topDecenas,
      topUnidades: dto.topUnidades,
      allDecenas: dto.allDecenas,
      allUnidades: dto.allUnidades,
      recentDraws: dto.recentDraws.map(this.toDraw)
    };
  }

  static toDateSummary(dto: DateSummaryResponseDto): DateSummary {
    return {
      queryType: dto.queryType as 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY',
      mes: dto.mes,
      dia: dto.dia,
      totalDraws: dto.totalDraws,
      topNumbers: dto.topNumbers,
      topDecenas: dto.topDecenas,
      topUnidades: dto.topUnidades,
      allDecenas: dto.allDecenas,
      allUnidades: dto.allUnidades,
      recentDraws: dto.recentDraws.map(this.toDraw)
    };
  }

  static toCreateDraw(dto: CreateDrawResponseDto): Draw {
    return {
      id: dto.id,
      drawDate: dto.drawDate,
      drawType: dto.drawType as 'MIDDAY' | 'EVENING',
      number: dto.number,
      centena: dto.centena,
      decena: dto.decena,
      unidad: dto.unidad,
      fireball: dto.fireball,
      createdAt: dto.createdAt
    };
  }

  private static toTransitionSummary(summary: any) {
    return {
      totalTransitions: summary.totalTransitions,
      mostFrequentNextNumber: summary.mostFrequentNextNumber,
      mostFrequentNextDecena: summary.mostFrequentNextDecena,
      mostFrequentNextUnidad: summary.mostFrequentNextUnidad,
      top10Numbers: summary.top10Numbers,
      allCounts: summary.allCounts
    };
  }

  private static toConsecutivePattern(pattern: any) {
    return {
      sequence: pattern.sequence,
      totalOccurrences: pattern.totalOccurrences,
      totalWithNextDraw: pattern.totalWithNextDraw,
      mostFrequentNextNumber: pattern.mostFrequentNextNumber,
      mostFrequentNextDecena: pattern.mostFrequentNextDecena,
      mostFrequentNextUnidad: pattern.mostFrequentNextUnidad,
      occurrences: pattern.occurrences.map((occ: any) => ({
        draw1: occ.draw1,
        draw2: occ.draw2,
        draw3: occ.draw3,
        status: occ.status as 'complete' | 'pending'
      }))
    };
  }

  private static toDraw(d: any): Draw {
    return {
      id: d.id,
      drawDate: d.drawDate,
      drawType: d.drawType as 'MIDDAY' | 'EVENING',
      number: d.number,
      centena: d.centena,
      decena: d.decena,
      unidad: d.unidad,
      fireball: d.fireball,
      createdAt: d.createdAt
    };
  }
}
