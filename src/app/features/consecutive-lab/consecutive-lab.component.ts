import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { SkeletonModule } from 'primeng/skeleton';
import { ConsecutiveDecisionStore } from './state/consecutive-decision.store';
import { SyncStore } from '../../core/state/sync.store';
import { SyncFreshnessBarComponent } from './components/sync-freshness-bar.component';
import { SequenceBuilderCardComponent } from './components/sequence-builder-card.component';
import { DecisionConvergencePanelComponent } from './components/decision-convergence-panel.component';
import { DimensionBreakdownTabsComponent } from './components/dimension-breakdown-tabs.component';
import { ConsecutiveTimelineTableComponent } from './components/consecutive-timeline-table.component';
import { EmptyOrErrorStateComponent } from '../../shared/ui/empty-or-error-state/empty-or-error-state.component';

/**
 * Laboratorio de consecutivos (contenedor "smart"):
 * sincroniza → confirma el par D1→D2 real → analiza qué es más probable en D3.
 * La URL (`?first=98&second=68&targetDraw=noche`) refleja la secuencia para poder compartirla.
 */
@Component({
    selector: 'app-consecutive-lab',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        SkeletonModule,
        SyncFreshnessBarComponent,
        SequenceBuilderCardComponent,
        DecisionConvergencePanelComponent,
        DimensionBreakdownTabsComponent,
        ConsecutiveTimelineTableComponent,
        EmptyOrErrorStateComponent
    ],
    template: `
        <div class="grid grid-cols-12 gap-8">
            <div class="col-span-12">
                <app-sync-freshness-bar
                    [context]="sync.decisionContext()"
                    [loading]="sync.statusLoading()"
                    [error]="sync.statusError()"
                    [busy]="sync.isBusy()"
                    [serverBusy]="sync.serverBusy()"
                    [progress]="sync.progress()"
                    [elapsed]="sync.elapsed()"
                    (syncRequested)="sync.start()"
                    (retry)="sync.loadStatus()"
                ></app-sync-freshness-bar>
            </div>

            <div class="col-span-12">
                <app-sequence-builder-card
                    [(first)]="store.first"
                    [(second)]="store.second"
                    [(targetDraw)]="store.targetDraw"
                    [canUseCurrent]="store.canUseCurrent()"
                    [isCurrent]="store.isCurrentSequence()"
                    [disabled]="sync.isBusy()"
                    (useCurrent)="store.useCurrentSequence()"
                    (swap)="store.swap()"
                ></app-sequence-builder-card>
            </div>

            @if (store.error()) {
                <div class="col-span-12">
                    <app-empty-or-error-state
                        icon="pi-exclamation-circle"
                        title="No se pudo cargar el análisis"
                        message="Revisa la conexión con el servidor e inténtalo de nuevo."
                        actionLabel="Reintentar"
                        (onAction)="store.analysisResource.reload()"
                    ></app-empty-or-error-state>
                </div>
            } @else if (!store.isValid()) {
                <div class="col-span-12">
                    <app-empty-or-error-state
                        icon="pi-arrow-right-arrow-left"
                        title="Elige una secuencia"
                        message="Escribe dos terminales de 2 dígitos, o usa la secuencia actual para analizar qué puede salir en el próximo sorteo."
                    ></app-empty-or-error-state>
                </div>
            } @else if (store.data(); as analysis) {
                @if (analysis.isActiveInLatestDraw) {
                    <div class="col-span-12">
                        <div class="card mb-0 flex items-center gap-3 border-l-4 border-primary">
                            <i class="pi pi-bullseye text-primary text-2xl"></i>
                            <span>
                                <strong>Esta secuencia est&aacute; en juego ahora mismo.</strong>
                                Los datos de abajo describen qu&eacute; sali&oacute; en el sorteo siguiente cada vez que ocurri&oacute; antes.
                            </span>
                        </div>
                    </div>
                }
                <div class="col-span-12">
                    <app-decision-convergence-panel [analysis]="analysis"></app-decision-convergence-panel>
                </div>
                <div class="col-span-12">
                    <app-dimension-breakdown-tabs [analysis]="analysis"></app-dimension-breakdown-tabs>
                </div>
                <div class="col-span-12">
                    <app-consecutive-timeline-table [analysis]="analysis"></app-consecutive-timeline-table>
                </div>
                <div class="col-span-12">
                    <small class="text-muted-color">Los porcentajes son frecuencias hist&oacute;ricas, no garantizan resultados futuros.</small>
                </div>
            } @else {
                <div class="col-span-12">
                    <p-skeleton height="22rem"></p-skeleton>
                </div>
            }
        </div>
    `
})
export class ConsecutiveLabComponent {
    readonly store = inject(ConsecutiveDecisionStore);
    readonly sync = inject(SyncStore);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    private lastDataVersion = this.sync.dataVersion();

    constructor() {
        // URL → store (carga inicial y botones atrás/adelante).
        this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
            this.store.applyQuery(params.get('first'), params.get('second'), params.get('targetDraw'));
        });

        // store → URL, sin añadir entradas al historial.
        effect(() => {
            const first = this.store.first();
            const second = this.store.second();
            const targetDraw = this.store.targetDraw();
            untracked(() => {
                void this.router.navigate([], {
                    relativeTo: this.route,
                    queryParams: { first: first || null, second: second || null, targetDraw: targetDraw === 'all' ? null : targetDraw },
                    queryParamsHandling: 'merge',
                    replaceUrl: true
                });
            });
        });

        // Tras una sincronización con sorteos nuevos, saltar al par real más reciente.
        effect(() => {
            const version = this.sync.dataVersion();
            if (version === this.lastDataVersion) return;
            this.lastDataVersion = version;
            untracked(() => this.store.useCurrentSequence());
        });

        void this.init();
    }

    /** Muestra qué hay en la BD y, si el usuario no eligió nada, propone la secuencia en juego. */
    private async init(): Promise<void> {
        await this.sync.loadStatus();
        if (!this.store.first() && !this.store.second()) {
            this.store.useCurrentSequence();
        }
    }
}
