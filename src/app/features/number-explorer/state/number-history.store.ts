import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { ActivatedRoute } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class NumberHistoryStore {
  private readonly repository = inject(Pick3AnalyticsRepository);
  private readonly route = inject(ActivatedRoute);

  readonly number = signal<string>('');

  readonly historyResource = resource({
    params: () => {
      const num = this.number().trim();
      return num ? num : undefined;
    },
    loader: ({ params }) => this.repository.getNumberHistory(params)
  });

  readonly data = computed(() =>
    this.historyResource.hasValue() ? this.historyResource.value() : null
  );
  readonly isLoading = this.historyResource.isLoading;
  readonly error = this.historyResource.error;

  setNumber(number: string): void {
    this.number.set(number);
  }

  constructor() {
    this.route.params.subscribe((params) => {
      const num = params['number'] || '';
      this.setNumber(num);
    });
  }
}
