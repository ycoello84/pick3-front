import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../domain/repositories/pick3-analytics.repository';
import { LatestDraw } from '../../domain/models/latest-draws.model';
import { DecisionContext, SyncProgress, SyncResult } from '../../domain/models/sync.model';
import { invalidateCache } from '../http/get-cache.interceptor';
import { SYNC_PROGRESS_STREAM } from '../../infrastructure/streams/sync-progress.stream';

/**
 * - `starting`: petición enviada, aún sin confirmación de progreso del servidor.
 * - `running`:  el servidor informó (SSE) que está descargando/guardando tiradas.
 * - `success` / `no-changes` / `error`: la petición terminó; el backend responde solo
 *   cuando el proceso realmente acabó, por lo que el estado es exacto (ya no se deduce).
 */
export type SyncStatus = 'idle' | 'starting' | 'running' | 'success' | 'no-changes' | 'error';

@Injectable({ providedIn: 'root' })
export class SyncStore {
    private readonly repository = inject(Pick3AnalyticsRepository);
    private readonly openProgressStream = inject(SYNC_PROGRESS_STREAM);

    readonly status = signal<SyncStatus>('idle');
    readonly startedAt = signal<number | null>(null);
    readonly newDraws = signal(0);
    readonly latest = signal<LatestDraw | null>(null);
    readonly errorMessage = signal<string | null>(null);
    /** Aumenta cuando hay datos nuevos; las pantallas lo usan para recargar. */
    readonly dataVersion = signal(0);
    readonly isBusy = computed(() => this.status() === 'starting' || this.status() === 'running');

    /** Progreso real (0-100) según el stream SSE; null si no hay o no está disponible. */
    readonly progress = signal<SyncProgress | null>(null);
    /** Las dos últimas tiradas reales y el turno que se juega a continuación (D3). */
    readonly decisionContext = signal<DecisionContext | null>(null);
    readonly lastResult = signal<SyncResult | null>(null);
    /** Algún lote de la fuente externa falló: los datos pueden estar incompletos. */
    readonly isPartial = signal(false);
    /** Otra pestaña/usuario tiene una sincronización en curso en el servidor. */
    readonly serverBusy = signal(false);
    readonly statusLoading = signal(false);
    readonly statusError = signal<string | null>(null);

    /** Contador privado que renueva elapsed() mientras el timer del topbar corre. */
    private readonly clockTick = signal(0);

    /** Tiempo transcurrido formateado "m:ss" desde que empezó la sincronización. */
    readonly elapsed = computed(() => {
        this.clockTick();
        const startedAt = this.startedAt();
        if (!startedAt) return '0:00';
        const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        const m = Math.floor(total / 60);
        const s = String(total % 60).padStart(2, '0');
        return `${m}:${s}`;
    });

    /** Lo llama el topbar (que es quien vive en todas las pantallas) cada segundo. */
    notifyClockTick(): void {
        this.clockTick.update((v) => v + 1);
    }

    /** Carga el estado del servidor y el contexto de decisión (barato: sin sincronizar). */
    async loadStatus(): Promise<void> {
        this.statusLoading.set(true);
        this.statusError.set(null);
        try {
            const info = await this.repository.getSyncStatus();
            this.decisionContext.set(info.decisionContext);
            this.serverBusy.set(info.state === 'RUNNING');
            if (info.lastResult) this.lastResult.set(info.lastResult);
        } catch (e) {
            this.statusError.set(this.describe(e));
        } finally {
            this.statusLoading.set(false);
        }
    }

    async start(): Promise<void> {
        if (this.isBusy()) return; // evita dos ingestas simultáneas desde esta pestaña
        this.status.set('starting');
        this.startedAt.set(Date.now());
        this.newDraws.set(0);
        this.latest.set(null);
        this.errorMessage.set(null);
        this.isPartial.set(false);
        this.progress.set(null);

        const closeStream = this.openProgressStream((p) => this.onProgress(p));
        try {
            const result = await this.repository.syncFromApi();
            this.applyResult(result);
        } catch (e) {
            this.errorMessage.set(this.describe(e));
            this.status.set('error');
            // Un 409 significa que el servidor sigue ocupado con otra sincronización.
            if (e instanceof HttpErrorResponse && e.status === 409) this.serverBusy.set(true);
        } finally {
            closeStream();
            this.progress.set(null);
        }
    }

    private onProgress(progress: SyncProgress): void {
        if (!this.isBusy()) return;
        this.progress.set(progress);
        if (progress.state === 'RUNNING' && this.status() === 'starting') {
            this.status.set('running');
        }
    }

    private applyResult(result: SyncResult): void {
        this.lastResult.set(result);
        this.decisionContext.set(result.decisionContext);
        this.serverBusy.set(false);
        this.isPartial.set(result.state === 'PARTIAL');
        this.newDraws.set(result.insertedNew);

        const latest = result.decisionContext.latest;
        this.latest.set(
            latest
                ? { id: latest.id, date: latest.date, shift: latest.shift, number: latest.number, terminal: latest.terminal }
                : null
        );

        if (result.state === 'FAILED') {
            this.errorMessage.set(result.errors[0] ?? 'La sincronización falló');
            this.status.set('error');
            return;
        }
        if (result.insertedNew > 0) {
            invalidateCache();
            this.dataVersion.update((v) => v + 1);
            this.status.set('success');
        } else {
            this.status.set('no-changes');
        }
    }

    private describe(e: unknown): string {
        if (e instanceof HttpErrorResponse) {
            if (e.status === 0) return 'No se pudo conectar con el servidor';
            if (e.status === 409) return 'Ya hay una sincronización en curso. Espera a que termine.';
            const message = (e.error as { message?: unknown } | null)?.message;
            if (typeof message === 'string' && message) return message;
            return `Error del servidor (${e.status})`;
        }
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
