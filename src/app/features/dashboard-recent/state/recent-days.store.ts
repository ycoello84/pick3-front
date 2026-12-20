import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { GlobalContextStore } from '../../../core/state/global-context.store';

@Injectable({ providedIn: 'root' })
export class RecentDaysStore {
  private readonly repository = inject(Pick3AnalyticsRepository);
  readonly globalContext = inject(GlobalContextStore);

  readonly daysWindow = signal<number>(15);

  readonly summaryResource = rxResource({
    request: () => ({
      days: this.daysWindow(),
      draw: this.globalContext.drawFilter()
    }),
    stream: async ({ request }: any) =>
      this.repository.getRecentDaysSummary(request.days, request.draw as 'all' | 'dia' | 'noche')
  } as any);

  readonly data = computed(() => this.summaryResource.value() ?? null);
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
