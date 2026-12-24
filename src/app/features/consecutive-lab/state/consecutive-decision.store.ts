import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { TargetDraw } from '../../../domain/models/consecutive-analysis.model';
import { SyncStore } from '../../../core/state/sync.store';
import { normalizeTerminal, parseTargetDraw, targetDrawFromShift } from '../consecutive-lab.utils';

/**
 * Estado del laboratorio de consecutivos: la secuencia D1 → D2 elegida, el turno
 * del tercer sorteo (D3) y el análisis resultante. Se recalcula solo cuando cambia
 * la secuencia, el turno o llegan sorteos nuevos de una sincronización.
 */
@Injectable({ providedIn: 'root' })
export class ConsecutiveDecisionStore {
    private readonly repository = inject(Pick3AnalyticsRepository);
    private readonly sync = inject(SyncStore);

    /** Texto tal como lo escribe el usuario (0-2 dígitos). */
    readonly first = signal('');
    readonly second = signal('');
    readonly targetDraw = signal<TargetDraw>('all');

    readonly firstTerminal = computed(() => normalizeTerminal(this.first()));
    readonly secondTerminal = computed(() => normalizeTerminal(this.second()));
    /** Hay dos terminales completos (2 dígitos) y se puede consultar. */
    readonly isValid = computed(() => this.firstTerminal() !== null && this.secondTerminal() !== null);

    readonly analysisResource = resource({
        params: () => {
            const first = this.firstTerminal();
            const second = this.secondTerminal();
            if (!first || !second) return undefined;
            return {
                first,
                second,
                targetDraw: this.targetDraw(),
                // Una sincronización con tiradas nuevas invalida el análisis anterior.
                version: this.sync.dataVersion()
            };
        },
        loader: ({ params }) => this.repository.getConsecutiveAnalysis(params.first, params.second, params.targetDraw)
    });

    readonly data = computed(() => (this.analysisResource.hasValue() ? this.analysisResource.value() : null));
    readonly isLoading = this.analysisResource.isLoading;
    readonly error = this.analysisResource.error;

    /** Hay dos tiradas reales en la BD con las que rellenar la secuencia. */
    readonly canUseCurrent = computed(() => {
        const ctx = this.sync.decisionContext();
        return !!ctx?.penultimate && !!ctx.latest;
    });

    /** La secuencia elegida coincide con las dos últimas tiradas reales. */
    readonly isCurrentSequence = computed(() => {
        const ctx = this.sync.decisionContext();
        return (
            !!ctx?.penultimate &&
            !!ctx.latest &&
            this.firstTerminal() === ctx.penultimate.terminal &&
            this.secondTerminal() === ctx.latest.terminal
        );
    });

    /** Rellena D1, D2 y el turno esperado de D3 con las dos últimas tiradas reales. */
    useCurrentSequence(): boolean {
        const ctx = this.sync.decisionContext();
        if (!ctx?.penultimate || !ctx.latest) return false;
        this.first.set(ctx.penultimate.terminal);
        this.second.set(ctx.latest.terminal);
        if (ctx.expectedNext) this.targetDraw.set(targetDrawFromShift(ctx.expectedNext.shift));
        return true;
    }

    swap(): void {
        const first = this.first();
        this.first.set(this.second());
        this.second.set(first);
    }

    /** Aplica los parámetros de la URL (`?first=98&second=68&targetDraw=noche`). */
    applyQuery(first: string | null, second: string | null, targetDraw: string | null): void {
        const f = first ?? '';
        const s = second ?? '';
        const t = parseTargetDraw(targetDraw);
        if (this.first() !== f) this.first.set(f);
        if (this.second() !== s) this.second.set(s);
        if (this.targetDraw() !== t) this.targetDraw.set(t);
    }
}
