import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';

@Injectable({ providedIn: 'root' })
export class ConsecutiveStore {
  private readonly repository = inject(Pick3AnalyticsRepository);

  readonly first = signal<string>('');
  readonly second = signal<string>('');

  readonly analysisResource = rxResource({
    request: () => ({ first: this.first(), second: this.second() }),
    stream: async ({ request }: any) =>
      request.first && request.second
        ? this.repository.getConsecutiveAnalysis(request.first, request.second)
        : null
  } as any);

  readonly data = computed(() => this.analysisResource.value() ?? null);
  readonly isLoading = this.analysisResource.isLoading;
  readonly error = this.analysisResource.error;

  setFirst(value: string): void { this.first.set(value); }
  setSecond(value: string): void { this.second.set(value); }
}
