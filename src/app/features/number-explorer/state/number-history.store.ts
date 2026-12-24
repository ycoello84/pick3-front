import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { SyncStore } from '../../../core/state/sync.store';
import { NumberHistoryProfile } from '../../../domain/models/number-history.model';

@Injectable({ providedIn: 'root' })
export class NumberHistoryStore {
    private readonly repository = inject(Pick3AnalyticsRepository);
    private readonly sync = inject(SyncStore);

    /** Número consultado; null = historial de la última tirada. */
    private readonly requested = signal<string | null>(null);

    readonly historyResource = resource({
        params: () => ({ number: this.requested(), version: this.sync.dataVersion() }),
        loader: async ({ params }): Promise<NumberHistoryProfile | null> => {
            const number = params.number ?? (await this.repository.getDrawsSnapshot(7)).latest?.terminal;
            return number ? this.repository.getNumberHistory(number) : null;
        }
    });

    readonly data = computed(() => (this.historyResource.hasValue() ? this.historyResource.value() : null));
    readonly isLoading = this.historyResource.isLoading;
    readonly error = this.historyResource.error;

    readonly isLatest = computed(() => this.requested() === null);

    /** Sin argumento carga el historial de la última tirada. */
    loadHistory(number?: string | null): void {
        const clean = number?.trim() || null;
        this.requested.set(clean);
    }
}
