import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Pick3AnalyticsRepository } from '../../domain/repositories/pick3-analytics.repository';
import { RecentDaysSummary } from '../../domain/models/recent-behavior.model';
import { NumberHistoryProfile } from '../../domain/models/number-history.model';
import { ConsecutiveAnalysis, TargetDraw } from '../../domain/models/consecutive-analysis.model';
import { SyncResult, SyncStatusInfo } from '../../domain/models/sync.model';
import { DaySummary } from '../../domain/models/temporal-summary.model';
import { DateSummary } from '../../domain/models/temporal-summary.model';
import { Draw, CreateDrawRequest } from '../../domain/models/draw.model';
import { API_ENDPOINTS } from '../../core/config/api-endpoints.const';
import { Pick3AnalyticsMapper } from '../mappers/pick3-analytics.mapper';
import { RecentDaysResponseDto, NumberHistoryResponseDto, ConsecutiveResponseDto, DaySummaryResponseDto, DateSummaryResponseDto, CreateDrawRequestDto, CreateDrawResponseDto, DrawsSnapshotResponseDto, SyncExecutionResultDto, SyncStatusResponseDto } from '../dto/recent-days-response.dto';
import { DrawsSnapshot } from '../../domain/models/latest-draws.model';
import { invalidateCache } from '../../core/http/get-cache.interceptor';

@Injectable({ providedIn: 'root' })
export class HttpPick3AnalyticsRepository implements Pick3AnalyticsRepository {
  private readonly http = inject(HttpClient);

  async getRecentDaysSummary(days: number, draw: 'all' | 'dia' | 'noche'): Promise<RecentDaysSummary> {
    const dto = await firstValueFrom(
      this.http.get<RecentDaysResponseDto>(API_ENDPOINTS.RECENT_DAYS_SUMMARY, { params: { days: String(days), draw } })
    );
    return Pick3AnalyticsMapper.toRecentDaysSummary(dto);
  }

  async getNumberHistory(number: string): Promise<NumberHistoryProfile> {
    const dto = await firstValueFrom(
      this.http.get<NumberHistoryResponseDto>(API_ENDPOINTS.NUMBER_HISTORY(number))
    );
    return Pick3AnalyticsMapper.toNumberHistoryDomain(dto);
  }

  async getConsecutiveAnalysis(first: string, second: string, targetDraw: TargetDraw = 'all'): Promise<ConsecutiveAnalysis> {
    const dto = await firstValueFrom(
      this.http.get<ConsecutiveResponseDto>(API_ENDPOINTS.CONSECUTIVE, { params: { first, second, targetDraw } })
    );
    if (!dto || typeof dto !== 'object' || !('numberSummary' in dto)) {
      // En producción vercel.json reescribe /api/* a index.html (200 + HTML).
      throw new Error('Respuesta inesperada del servidor');
    }
    return Pick3AnalyticsMapper.toConsecutiveAnalysis(dto);
  }

  async getDaySummary(day: string, draw: 'all' | 'dia' | 'noche'): Promise<DaySummary> {
    const dto = await firstValueFrom(
      this.http.get<DaySummaryResponseDto>(API_ENDPOINTS.DAY_SUMMARY(day), { params: { draw } })
    );
    return Pick3AnalyticsMapper.toDaySummary(dto);
  }

  async getDateSummary(
    mes: number,
    dia: number,
    draw: 'all' | 'dia' | 'noche',
    queryType: 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY'
  ): Promise<DateSummary> {
    const dto = await firstValueFrom(
      this.http.get<DateSummaryResponseDto>(API_ENDPOINTS.DATE_SUMMARY, {
        params: { mes: String(mes), dia: String(dia), draw, queryType }
      })
    );
    return Pick3AnalyticsMapper.toDateSummary(dto);
  }

  async recordDraw(request: CreateDrawRequest): Promise<Draw> {
    const dto: CreateDrawRequestDto = {
      drawDate: request.drawDate,
      drawType: request.drawType,
      number: request.number,
      fireball: request.fireball
    };
    const response = await firstValueFrom(
      this.http.post<CreateDrawResponseDto>(API_ENDPOINTS.RECORD_DRAW, dto)
    );
    invalidateCache();
    return Pick3AnalyticsMapper.toCreateDraw(response);
  }

  async syncFromApi(): Promise<SyncResult> {
    const dto = await firstValueFrom(this.http.post<SyncExecutionResultDto>(API_ENDPOINTS.SYNC, {}));
    // En producción vercel.json reescribe todas las rutas a index.html: si no llega el
    // resultado estructurado, no es el backend y no hay que dar la sincronización por buena.
    if (!dto || typeof dto !== 'object' || !dto.metrics || !dto.decisionContext) {
      throw new Error('Respuesta inesperada del servidor de sincronización');
    }
    invalidateCache();
    return Pick3AnalyticsMapper.toSyncResult(dto);
  }

  async getSyncStatus(): Promise<SyncStatusInfo> {
    const dto = await firstValueFrom(this.http.get<SyncStatusResponseDto>(API_ENDPOINTS.SYNC_STATUS));
    if (!dto || typeof dto !== 'object' || !dto.decisionContext) {
      throw new Error('Respuesta inesperada del servidor');
    }
    return Pick3AnalyticsMapper.toSyncStatus(dto);
  }

  async getDrawsSnapshot(days = 60): Promise<DrawsSnapshot> {
    const dto = await firstValueFrom(
      this.http.get<DrawsSnapshotResponseDto>(API_ENDPOINTS.RECENT_DAYS_SUMMARY, {
        params: { days: String(days), draw: 'all' }
      })
    );
    return Pick3AnalyticsMapper.toDrawsSnapshot(dto);
  }
}
