import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';

type QueryType = 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY';

@Injectable({ providedIn: 'root' })
export class DateSummaryStore {
  private readonly repository = inject(Pick3AnalyticsRepository);

  readonly mes = signal<number>(new Date().getMonth() + 1);
  readonly dia = signal<number>(new Date().getDate());
  readonly queryType = signal<QueryType>('MONTH_AND_DAY');
  readonly draw = signal<'all' | 'dia' | 'noche'>('all');

  readonly summaryResource = rxResource({
    request: () => ({
      mes: this.mes(),
      dia: this.dia(),
      draw: this.draw(),
      queryType: this.queryType()
    }),
    stream: async ({ request }: any) =>
      this.repository.getDateSummary(request.mes, request.dia, request.draw as 'all' | 'dia' | 'noche', request.queryType)
  } as any);

  readonly data = computed(() => this.summaryResource.value() ?? null);
  readonly isLoading = this.summaryResource.isLoading;
  readonly error = this.summaryResource.error;

  setMes(value: number): void { this.mes.set(value); }
  setDia(value: number): void { this.dia.set(value); }
  setQueryType(value: QueryType): void { this.queryType.set(value); }
  setDraw(draw: 'all' | 'dia' | 'noche'): void { this.draw.set(draw); }

  maxDayForMonth(month: number, year: number = new Date().getFullYear()): number {
    return new Date(year, month, 0).getDate();
  }
}
