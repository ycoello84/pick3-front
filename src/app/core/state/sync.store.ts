import { Injectable, computed, inject, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../domain/repositories/pick3-analytics.repository';
import { LatestDraw } from '../../domain/models/latest-draws.model';

/** Signal de refresco global para que elapsed() se recalcule cada segundo sin zone. */
export const syncClockTick = signal(0);

export type SyncStatus = 'idle' | 'starting' | 'running' | 'success' | 'no-changes' | 'error';

const POLL_MS = 5_000;
const MAX_WAIT_MS = 180_000;
const STABLE_POLLS = 3;
const MAX_FAILURES = 3;

@Injectable({ providedIn: 'root' })
export class SyncStore {
    private readonly repository = inject(Pick3AnalyticsRepository);

    readonly status = signal<SyncStatus>('idle');
    readonly startedAt = signal<number | null>(null);
    readonly newDraws = signal(0);
    readonly latest = signal<LatestDraw | null>(null);
    readonly errorMessage = signal<string | null>(null);
    /** Aumenta cuando hay datos nuevos; las pantallas lo usan para recargar. */
    readonly dataVersion = signal(0);
    readonly isBusy = computed(() => this.status() === 'starting' || this.status() === 'running');

    /** Tiempo transcurrido formateado "m:ss" desde que empezó la sincronización. */
    readonly elapsed = computed(() => {
        syncClockTick();
        const startedAt = this.startedAt();
        if (!startedAt) return '0:00';
        const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        const m = Math.floor(total / 60);
        const s = String(total % 60).padStart(2, '0');
        return `${m}:${s}`;
    });

    async start(): Promise<void> {
        if (this.isBusy()) return; // evita dos ingestas simultaneas
        this.status.set('starting');
        this.startedAt.set(Date.now());
        this.newDraws.set(0);
        this.latest.set(null);
        this.errorMessage.set(null);
        try {
            const before = new Set((await this.repository.getDrawsSnapshot()).ids);
            await this.repository.syncFromApi();
            this.status.set('running');
            await this.waitForNewDraws(before);
        } catch (e) {
            this.errorMessage.set(this.describe(e));
            this.status.set('error');
        }
    }

    private async waitForNewDraws(before: Set<number>): Promise<void> {
        const deadline = Date.now() + MAX_WAIT_MS;
        let found = 0;
        let stable = 0;
        let failures = 0;
        while (Date.now() < deadline && !(found > 0 && stable >= STABLE_POLLS)) {
            await new Promise((resolve) => setTimeout(resolve, POLL_MS));
            try {
                const snapshot = await this.repository.getDrawsSnapshot();
                const count = snapshot.ids.filter((id) => !before.has(id)).length;
                failures = 0;
                stable = count === found ? stable + 1 : 0;
                found = count;
                this.newDraws.set(count);
                this.latest.set(snapshot.latest);
            } catch {
                if (++failures >= MAX_FAILURES) throw new Error('Consulta repetida fallida durante la sincronización');
            }
        }
        if (found > 0) this.dataVersion.update((v) => v + 1);
        this.status.set(found > 0 ? 'success' : 'no-changes');
    }

    private describe(e: unknown): string {
        if (e instanceof Error) {
            if (e.message === 'Failed to fetch' || e.name === 'TypeError') {
                return 'No se pudo conectar con el servidor';
            }
            if (e.message.includes('inesperada')) return 'Respuesta inesperada del servidor';
            return e.message;
        }
        return 'Error desconocido al actualizar';
    }
}
