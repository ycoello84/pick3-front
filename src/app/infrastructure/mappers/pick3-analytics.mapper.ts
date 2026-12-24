import { NumberHistoryResponseDto, NumberHistoryDrawDto, TransitionSummaryDto, TransitionEntryDto, RecentDaysResponseDto, ConsecutiveResponseDto, ConsecutiveDrawDto, ConsecutiveOccurrenceDto, RankingItemDto, DaySummaryResponseDto, DateSummaryResponseDto, CreateDrawResponseDto, DrawsSnapshotResponseDto, DrawsSnapshotDrawDto, DecisionContextDto, SyncDrawSnapshotDto, SyncExecutionResultDto, SyncProgressEventDto, SyncStatusResponseDto } from '../dto/recent-days-response.dto';
import { NumberHistoryProfile, TransitionSummary, HistoryDraw } from '../../domain/models/number-history.model';
import { TransitionEntry } from '../../domain/models/transition-entry.model';
import { LatestDraw, DrawsSnapshot } from '../../domain/models/latest-draws.model';
import { RecentDaysSummary } from '../../domain/models/recent-behavior.model';
import { ConsecutiveAnalysis, ConsecutiveDimension, ConsecutiveDraw, ConsecutiveOccurrence, RankingEntry } from '../../domain/models/consecutive-analysis.model';
import { DecisionContext, DecisionDraw, SyncProgress, SyncResult, SyncStatusInfo } from '../../domain/models/sync.model';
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
      terminal: this.normalizeTerminalNumber(dto.number !== undefined && dto.number !== null ? Number(dto.number) : null) ?? dto.number,
      decena: dto.decena,
      unidad: dto.unidad,
      totalOccurrences: dto.totalOccurrences,
      lastSeenIsoDate: this.toIsoDate(dto.recentDraws[0]?.fecha) ?? this.toIsoDate(dto.lastDate),
      lastFollowingTerminal: this.normalizeTerminalNumber(dto.lastNumber),
      lastPrecedingTerminal: this.normalizeTerminalNumber(dto.beforeNumber),
      nextTransitions: this.toTransitionSummary(dto.nextSummary),
      previousTransitions: this.toTransitionSummary(dto.beforeSummary),
      recentDraws: (dto.recentDraws ?? []).map((d) => this.toHistoryDraw(d))
    };
  }

  /** Convierte una fecha ("YYYY-MM-DD", ISO completo o Date serializado) a "YYYY-MM-DD" local. */
  static toIsoDate(value: string | null | undefined): string | null {
    if (!value) return null;
    const direct = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (direct) return direct[0];
    const d = new Date(value);
    if (isNaN(d.getTime())) return null;
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }

  /** Normaliza el turno del backend ("Dia", "Dia", "Noche", ...) a 'DIA' | 'NOCHE'. */
  static toShift(draw: string | null | undefined): 'DIA' | 'NOCHE' {
    const norm = (draw ?? '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return norm.startsWith('noche') ? 'NOCHE' : 'DIA';
  }

  static toDrawsSnapshot(dto: DrawsSnapshotResponseDto): DrawsSnapshot {
    const ids: number[] = [];
    const days = [...(dto.dailyBreakdown ?? [])].sort((a, b) => b.date.localeCompare(a.date));
    for (const day of days) {
      for (const draw of day.draws ?? []) {
        ids.push(draw.id);
      }
    }
    // recentDraws puede traer ids que no están en el breakdown del rango.
    for (const draw of dto.recentDraws ?? []) {
      if (!ids.includes(draw.id)) ids.push(draw.id);
    }
    const latest = this.toLatestDraw(dto.recentDraws?.[0] ?? days[0]?.draws?.[0], days[0]?.date);
    return { ids, latest };
  }

  private static toLatestDraw(draw: DrawsSnapshotDrawDto | undefined, fallbackDate?: string): LatestDraw | null {
    if (!draw) return null;
    const terminal = 'number2Digits' in draw ? draw.number2Digits ?? this.terminalOf(draw.fijo) : this.terminalOf(draw.fijo);
    const date = 'fecha' in draw ? this.toIsoDate(draw.fecha) ?? fallbackDate ?? '' : fallbackDate ?? '';
    return {
      id: draw.id,
      date,
      shift: this.toShift(draw.draw),
      number: String(draw.fijo ?? '').padStart(3, '0'),
      terminal: terminal.padStart(2, '0')
    };
  }

  private static terminalOf(fijo: string | null | undefined): string {
    const clean = (fijo ?? '').trim();
    return clean.length >= 2 ? clean.slice(-2) : clean.padStart(2, '0');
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
    const { numberSummary, decenaSummary, unidadSummary } = dto;
    return {
      firstNumber: dto.query.firstNumber,
      secondNumber: dto.query.secondNumber,
      targetDraw: dto.query.targetDraw ?? 'all',
      sampleConfidence: {
        exact: dto.sampleConfidence.number,
        decena: dto.sampleConfidence.decena,
        unidad: dto.sampleConfidence.unidad
      },
      candidates: (dto.decisionInsights?.candidates ?? []).map((c) => ({ ...c })),
      isActiveInLatestDraw: dto.decisionInsights?.isActiveInLatestDraw ?? false,
      exact: this.toConsecutiveDimension(numberSummary, {
        decenas: numberSummary.allDecenas,
        unidades: numberSummary.allUnidades,
        occurrences: numberSummary.occurrences
      }),
      decenas: this.toConsecutiveDimension(decenaSummary, {
        decenas: decenaSummary.topDecenas,
        unidades: decenaSummary.topUnidades,
        occurrences: decenaSummary.recentOccurrences
      }),
      unidades: this.toConsecutiveDimension(unidadSummary, {
        decenas: unidadSummary.topDecenas,
        unidades: unidadSummary.topUnidades,
        occurrences: unidadSummary.recentOccurrences
      })
    };
  }

  /* ---------- Sincronización ---------- */

  static toSyncResult(dto: SyncExecutionResultDto): SyncResult {
    return {
      syncId: dto.syncId,
      state: dto.state,
      mode: dto.mode,
      durationMs: dto.durationMs,
      range: { from: dto.range?.fromDate ?? '', to: dto.range?.toDate ?? '' },
      fetched: dto.metrics?.fetchedFromApi ?? 0,
      insertedNew: dto.metrics?.insertedNew ?? 0,
      skippedExisting: dto.metrics?.skippedExisting ?? 0,
      batchesFailed: dto.metrics?.batchesFailed ?? 0,
      errors: dto.errors ?? [],
      decisionContext: this.toDecisionContext(dto.decisionContext)
    };
  }

  static toSyncProgress(dto: SyncProgressEventDto): SyncProgress {
    return {
      state: dto.state,
      percentage: Math.max(0, Math.min(100, Math.round(dto.percentage ?? 0))),
      message: dto.message ?? '',
      insertedNew: dto.insertedNew ?? 0,
      skippedExisting: dto.skippedExisting ?? 0
    };
  }

  static toSyncStatus(dto: SyncStatusResponseDto): SyncStatusInfo {
    return {
      state: dto.state,
      progress: dto.progress ? this.toSyncProgress(dto.progress) : null,
      lastResult: dto.lastResult ? this.toSyncResult(dto.lastResult) : null,
      decisionContext: this.toDecisionContext(dto.decisionContext)
    };
  }

  static toDecisionContext(dto: DecisionContextDto | null | undefined): DecisionContext {
    return {
      penultimate: this.toDecisionDraw(dto?.penultimateDraw),
      latest: this.toDecisionDraw(dto?.latestDraw),
      areStrictlyConsecutive: dto?.areStrictlyConsecutive ?? false,
      expectedNext: dto?.expectedNextTurn
        ? {
            date: this.toIsoDate(dto.expectedNextTurn.expectedDate) ?? dto.expectedNextTurn.expectedDate,
            shift: this.toShift(dto.expectedNextTurn.expectedDraw)
          }
        : null
    };
  }

  private static toDecisionDraw(dto: SyncDrawSnapshotDto | null | undefined): DecisionDraw | null {
    if (!dto) return null;
    return {
      id: dto.id,
      date: this.toIsoDate(dto.fecha) ?? dto.fecha,
      dayName: dto.dia ?? '',
      shift: this.toShift(dto.draw),
      number: String(dto.fijo ?? '').padStart(3, '0'),
      terminal: (dto.number2Digits ?? this.terminalOf(dto.fijo)).padStart(2, '0')
    };
  }

  private static toConsecutiveDimension(
    pattern: {
      sequence: string;
      totalOccurrences: number;
      totalWithNextDraw: number;
      mostFrequentNextNumber: RankingItemDto | null;
      mostFrequentNextDecena: RankingItemDto | null;
      mostFrequentNextUnidad: RankingItemDto | null;
      topNumbers: RankingItemDto[];
    },
    extra: { decenas: RankingItemDto[]; unidades: RankingItemDto[]; occurrences: ConsecutiveOccurrenceDto[] }
  ): ConsecutiveDimension {
    return {
      sequence: pattern.sequence,
      totalOccurrences: pattern.totalOccurrences,
      totalWithNextDraw: pattern.totalWithNextDraw,
      mostFrequentNumber: this.toRankingEntry(pattern.mostFrequentNextNumber),
      mostFrequentDecena: this.toRankingEntry(pattern.mostFrequentNextDecena),
      mostFrequentUnidad: this.toRankingEntry(pattern.mostFrequentNextUnidad),
      topNumbers: (pattern.topNumbers ?? []).map((r) => ({ ...r })),
      topDecenas: (extra.decenas ?? []).map((r) => ({ ...r })),
      topUnidades: (extra.unidades ?? []).map((r) => ({ ...r })),
      occurrences: (extra.occurrences ?? []).map((o) => this.toConsecutiveOccurrence(o))
    };
  }

  private static toRankingEntry(entry: RankingItemDto | null | undefined): RankingEntry | null {
    return entry ? { value: entry.value, count: entry.count, percentage: entry.percentage } : null;
  }

  private static toConsecutiveOccurrence(dto: ConsecutiveOccurrenceDto): ConsecutiveOccurrence {
    return {
      first: this.toConsecutiveDraw(dto.firstDraw),
      second: this.toConsecutiveDraw(dto.secondDraw),
      next: dto.nextDraw ? this.toConsecutiveDraw(dto.nextDraw) : null,
      isPending: dto.isPending === true
    };
  }

  private static toConsecutiveDraw(dto: ConsecutiveDrawDto): ConsecutiveDraw {
    return {
      id: dto.id,
      date: this.toIsoDate(dto.fecha) ?? '',
      shift: this.toShift(dto.draw),
      number: String(dto.fijo ?? '').padStart(3, '0'),
      terminal: (dto.number2Digits ?? this.terminalOf(dto.fijo)).padStart(2, '0'),
      decena: dto.decena,
      unidad: dto.unidad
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

  private static toTransitionSummary(summary: TransitionSummaryDto | undefined): TransitionSummary {
    return {
      totalTransitions: summary?.totalTransitions ?? 0,
      mostFrequentNumber: this.toTransitionEntry(summary?.mostFrequentNumber),
      mostFrequentDecena: this.toTransitionEntry(summary?.mostFrequentDecena),
      mostFrequentUnidad: this.toTransitionEntry(summary?.mostFrequentUnidad),
      topNumbers: (summary?.topNumbers ?? []).map((e) => this.toTransitionEntry(e)!),
      topDecenas: (summary?.topDecenas ?? []).map((e) => this.toTransitionEntry(e)!),
      topUnidades: (summary?.topUnidades ?? []).map((e) => this.toTransitionEntry(e)!),
      allCounts: summary?.allCounts ?? {}
    };
  }

  private static toTransitionEntry(entry: TransitionEntryDto | null | undefined): TransitionEntry | null {
    if (!entry) return null;
    return {
      terminal: entry.value,
      count: entry.count,
      percentage: entry.percentage
    };
  }

  private static toHistoryDraw(d: NumberHistoryDrawDto): HistoryDraw {
    const number = String(d.fijo ?? '').padStart(3, '0');
    const centena = d.centena ?? Number(number.charAt(0));
    const decena = d.decena ?? Number(number.charAt(1));
    const unidad = d.unidad ?? Number(number.charAt(2));
    return {
      id: d.id,
      date: this.toIsoDate(d.fecha) ?? '',
      shift: this.toShift(d.draw),
      number,
      centena,
      decena,
      unidad,
      corrido: d.corrido ?? ''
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
