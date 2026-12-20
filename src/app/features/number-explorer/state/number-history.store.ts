import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { ActivatedRoute } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class NumberHistoryStore {
  private readonly repository = inject(Pick3AnalyticsRepository);
  private readonly route = inject(ActivatedRoute);

  readonly number = signal<string>('');

  readonly historyResource = rxResource({
    request: () => this.number(),
    stream: async ({ request }: any) => this.repository.getNumberHistory(request)
  } as any);

  readonly data = computed(() => this.historyResource.value() ?? null);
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
