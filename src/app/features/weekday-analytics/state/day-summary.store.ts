import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';

@Injectable({ providedIn: 'root' })
export class DaySummaryStore {
  private readonly repository = inject(Pick3AnalyticsRepository);

  readonly day = signal<string>('lunes');
  readonly draw = signal<'all' | 'dia' | 'noche'>('all');

  readonly summaryResource = rxResource({
    request: () => ({ day: this.day(), draw: this.draw() }),
    stream: async ({ request }: any) => this.repository.getDaySummary(request.day, request.draw as 'all' | 'dia' | 'noche')
  } as any);

  readonly data = computed(() => this.summaryResource.value() ?? null);
  readonly isLoading = this.summaryResource.isLoading;
  readonly error = this.summaryResource.error;

  setDay(day: string): void { this.day.set(day); }
  setDraw(draw: 'all' | 'dia' | 'noche'): void { this.draw.set(draw); }
}
