import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';

@Injectable({ providedIn: 'root' })
export class ConsecutiveStore {
  private readonly repository = inject(Pick3AnalyticsRepository);

  readonly first = signal<string>('');
  readonly second = signal<string>('');

  readonly analysisResource = resource({
    params: () => {
      const first = this.first().trim();
      const second = this.second().trim();
      return first && second ? { first, second } : undefined;
    },
    loader: ({ params }) =>
      this.repository.getConsecutiveAnalysis(params.first, params.second)
  });

  readonly data = computed(() =>
    this.analysisResource.hasValue() ? this.analysisResource.value() : null
  );
  readonly isLoading = this.analysisResource.isLoading;
  readonly error = this.analysisResource.error;

  setFirst(value: string): void { this.first.set(value); }
  setSecond(value: string): void { this.second.set(value); }
}
