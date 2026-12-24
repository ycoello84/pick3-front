import { InjectionToken } from '@angular/core';
import { RecentDaysSummary } from '../models/recent-behavior.model';
import { NumberHistoryProfile } from '../models/number-history.model';
import { ConsecutiveAnalysis, TargetDraw } from '../models/consecutive-analysis.model';
import { SyncResult, SyncStatusInfo } from '../models/sync.model';
import { DaySummary } from '../models/temporal-summary.model';
import { DateSummary } from '../models/temporal-summary.model';
import { CreateDrawRequest, Draw } from '../models/draw.model';
import { DrawsSnapshot } from '../models/latest-draws.model';

export abstract class Pick3AnalyticsRepository {
  abstract getRecentDaysSummary(days: number, draw: 'all' | 'dia' | 'noche'): Promise<RecentDaysSummary>;
  abstract getNumberHistory(number: string): Promise<NumberHistoryProfile>;
  abstract getConsecutiveAnalysis(first: string, second: string, targetDraw?: TargetDraw): Promise<ConsecutiveAnalysis>;
  abstract getDaySummary(day: string, draw: 'all' | 'dia' | 'noche'): Promise<DaySummary>;
  abstract getDateSummary(mes: number, dia: number, draw: 'all' | 'dia' | 'noche', queryType: 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY'): Promise<DateSummary>;
  abstract recordDraw(request: CreateDrawRequest): Promise<Draw>;
  /** Sincroniza con la fuente externa. Resuelve solo cuando el backend terminó. */
  abstract syncFromApi(): Promise<SyncResult>;
  /** Estado de la sincronización y las dos últimas tiradas reales (D1 → D2). */
  abstract getSyncStatus(): Promise<SyncStatusInfo>;
  abstract getDrawsSnapshot(days?: number): Promise<DrawsSnapshot>;
}

export const PICK3_ANALYTICS_REPOSITORY = new InjectionToken<Pick3AnalyticsRepository>('Pick3AnalyticsRepository');
