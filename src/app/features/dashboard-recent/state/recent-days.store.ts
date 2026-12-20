import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { GlobalContextStore } from '../../../core/state/global-context.store';

@Injectable({ providedIn: 'root' })
export class RecentDaysStore {
  private readonly repository = inject(Pick3AnalyticsRepository);
  readonly globalContext = inject(GlobalContextStore);

  readonly daysWindow = signal<number>(15);

  readonly summaryResource = resource({
    params: () => ({
      days: this.daysWindow(),
      draw: this.globalContext.drawFilter()
    }),
    loader: ({ params }) =>
      this.repository.getRecentDaysSummary(params.days, params.draw as 'all' | 'dia' | 'noche')
  });

  readonly data = computed(() =>
    this.summaryResource.hasValue() ? this.summaryResource.value() : null
  );
  readonly isLoading = this.summaryResource.isLoading;
  readonly error = this.summaryResource.error;

  readonly hotDecenas = computed(() =>
    (this.data() as any)?.decenas.digitsDetail.filter((d: any) => d.status === 'HOT') ?? []
  );

  readonly coldUnidades = computed(() =>
    (this.data() as any)?.unidades.digitsDetail
      .filter((u: any) => u.status === 'COLD')
      .sort((a: any, b: any) => b.drawsSinceLastSeen - a.drawsSinceLastSeen) ?? []
  );

  setDaysWindow(days: number): void {
    const clamped = Math.min(180, Math.max(7, Math.trunc(days)));
    this.daysWindow.set(clamped);
  }
}
