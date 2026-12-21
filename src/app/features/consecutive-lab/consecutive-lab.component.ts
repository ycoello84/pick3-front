import { Component, inject, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { TabsModule } from 'primeng/tabs';
import { ProgressBarModule } from 'primeng/progressbar';
import { BadgeModule } from 'primeng/badge';
import { SkeletonModule } from 'primeng/skeleton';
import { TimelineModule } from 'primeng/timeline';
import { ConsecutiveStore } from './state/consecutive.store';
import { LotteryBallComponent } from '../../shared/ui/lottery-ball/lottery-ball.component';
import { DrawShiftBadgeComponent } from '../../shared/ui/draw-shift-badge/draw-shift-badge.component';
import { EmptyOrErrorStateComponent } from '../../shared/ui/empty-or-error-state/empty-or-error-state.component';
import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner/loading-spinner.component';
import { PadTwoDigitsPipe, SafeDrawDatePipe } from '../../shared/pipes/format.pipes';

@Component({
    selector: 'app-consecutive-lab',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterModule,
        TabsModule,
        ProgressBarModule,
        BadgeModule,
        SkeletonModule,
        TimelineModule,
        LotteryBallComponent,
        DrawShiftBadgeComponent,
        EmptyOrErrorStateComponent,
        LoadingSpinnerComponent,
        PadTwoDigitsPipe,
        SafeDrawDatePipe
    ],
    template: `
        <div class="consecutive-page">
            <app-empty-or-error-state
                *ngIf="store.error() && !data"
                icon="pi-exclamation-circle"
                title="Error al cargar el análisis de consecutivos"
                message="No se pudo obtener el análisis de secuencias."
                actionLabel="Reintentar"
                (onAction)="store.analysisResource.reload()"
            ></app-empty-or-error-state>

            <div class="sequence-builder">
                <div class="selector-row">
                    <div class="selector-group">
                        <label class="selector-label">Primer Sorteo</label>
                        <input type="text" class="selector-input" maxlength="2" [(ngModel)]="firstValue" (input)="onFirstChange($event)" placeholder="00"/>
                    </div>
                    <div class="selector-group">
                        <label class="selector-label">Segundo Sorteo</label>
                        <input type="text" class="selector-input" maxlength="2" [(ngModel)]="secondValue" (input)="onSecondChange($event)" placeholder="00"/>
                    </div>
                    <button class="btn-swap" (click)="swap()">Invertir</button>
                    <button class="btn-analyze" (click)="analyze()">Analizar Pronóstico D3</button>
                </div>
                <div class="query-hint" *ngIf="firstValue || secondValue">
                    ?first={{ firstValue | padTwoDigits }}&second={{ secondValue | padTwoDigits }}
                </div>
            </div>

            <ng-container *ngIf="data && !store.error()">
                <p-tabs value="0">
                    <p-tablist>
                        <p-tab value="0">Secuencia de Números</p-tab>
                        <p-tab value="1">Decenas</p-tab>
                        <p-tab value="2">Unidades</p-tab>
                    </p-tablist>
                    <p-tabpanels>
                        <p-tabpanel value="0">
                            <div class="analysis-panel">
                                <div class="pattern-summary">
                                    <span class="pattern-label">Secuencia:</span>
                                    <span class="pattern-value">{{ data.numberSummary.sequence }}</span>
                                    <span class="pattern-label">Total ocurrencias:</span>
                                    <span class="pattern-value">{{ data.numberSummary.totalOccurrences }}</span>
                                    <span class="pattern-label">Con tercer sorteo:</span>
                                    <span class="pattern-value">{{ data.numberSummary.totalWithNextDraw }}</span>
                                </div>
                                <div class="prediction-pod">
                                    <div class="pred-card">
                                        <div class="pred-label">D3 Número</div>
                                        <div class="pred-value">{{ data.numberSummary.mostFrequentNextNumber.terminal | padTwoDigits }}</div>
                                        <div class="pred-pct">{{ data.numberSummary.mostFrequentNextNumber.percentage }}%</div>
                                    </div>
                                    <div class="pred-card">
                                        <div class="pred-label">D3 Decena</div>
                                        <div class="pred-value">{{ data.numberSummary.mostFrequentNextDecena.terminal | padTwoDigits }}</div>
                                        <div class="pred-pct">{{ data.numberSummary.mostFrequentNextDecena.percentage }}%</div>
                                    </div>
                                    <div class="pred-card">
                                        <div class="pred-label">D3 Unidad</div>
                                        <div class="pred-value">{{ data.numberSummary.mostFrequentNextUnidad.terminal | padTwoDigits }}</div>
                                        <div class="pred-pct">{{ data.numberSummary.mostFrequentNextUnidad.percentage }}%</div>
                                    </div>
                                </div>
                                <div class="occurrences-section">
                                    <h4>Historial Encadenado</h4>
                                    <p-timeline [value]="data.numberSummary.occurrences" [align]="align">
                                        <ng-template pTemplate="marker" let-event>
                                            <div class="timeline-marker" [class]="'status-' + event.status">{{ event.status === 'complete' ? '✓' : '?' }}</div>
                                        </ng-template>
                                        <ng-template pTemplate="content" let-event>
                                            <div class="timeline-content">
                                                <div class="event-step">
                                                    <span class="step-label">Sorteo 1</span>
                                                    <app-lottery-ball [value]="event.draw1.number"></app-lottery-ball>
                                                    <app-draw-shift-badge [shift]="event.draw1.drawType"></app-draw-shift-badge>
                                                    <span class="event-date">{{ event.draw1.drawDate | safeDrawDate : 'short' }}</span>
                                                </div>
                                                <div class="event-arrow">➔</div>
                                                <div class="event-step">
                                                    <span class="step-label">Sorteo 2</span>
                                                    <app-lottery-ball [value]="event.draw2.number"></app-lottery-ball>
                                                    <app-draw-shift-badge [shift]="event.draw2.drawType"></app-draw-shift-badge>
                                                    <span class="event-date">{{ event.draw2.drawDate | safeDrawDate : 'short' }}</span>
                                                </div>
                                                <div class="event-arrow">➔</div>
                                                <div class="event-step" [class]="'event-result-' + event.status">
                                                    <span class="step-label">Sorteo 3</span>
                                                    <span *ngIf="event.draw3" class="result-ball">
                                                        <app-lottery-ball [value]="event.draw3.number"></app-lottery-ball>
                                                    </span>
                                                    <span *ngIf="!event.draw3" class="result-pending">Pendiente</span>
                                                    <span class="event-date">{{ event.draw3 ? (event.draw3.drawDate | safeDrawDate : 'short') : '' }}</span>
                                                </div>
                                            </div>
                                        </ng-template>
                                    </p-timeline>
                                </div>
                            </div>
                        </p-tabpanel>
                        <p-tabpanel value="1">
                            <div class="summary-tab">
                                <h4>Decena {{ data.decenaSummary.sequence.charAt(0) }} → {{ data.decenaSummary.sequence.charAt(2) }}</h4>
                                <div class="pred-card">
                                    <div class="pred-label">Decena siguiente más probable</div>
                                    <div class="pred-value">{{ data.decenaSummary.mostFrequentNextDecena.terminal | padTwoDigits }}</div>
                                    <div class="pred-pct">{{ data.decenaSummary.mostFrequentNextDecena.percentage }}%</div>
                                </div>
                            </div>
                        </p-tabpanel>
                        <p-tabpanel value="2">
                            <div class="summary-tab">
                                <h4>Unidad {{ data.unidadSummary.sequence.charAt(0) }} → {{ data.unidadSummary.sequence.charAt(2) }}</h4>
                                <div class="pred-card">
                                    <div class="pred-label">Unidad siguiente más probable</div>
                                    <div class="pred-value">{{ data.unidadSummary.mostFrequentNextUnidad.terminal | padTwoDigits }}</div>
                                    <div class="pred-pct">{{ data.unidadSummary.mostFrequentNextUnidad.percentage }}%</div>
                                </div>
                            </div>
                        </p-tabpanel>
                    </p-tabpanels>
                </p-tabs>
            </ng-container>

            <p-skeleton *ngIf="store.isLoading()" class="consecutive-skeleton"></p-skeleton>
            <app-loading-spinner
                *ngIf="store.isLoading()"
                [visible]="store.isLoading()"
                message="Analizando secuencia de consecutivos..."
            ></app-loading-spinner>
        </div>
    `,
    styles: [`
        .consecutive-page { padding: 1.5rem; max-width: 1200px; margin: 0 auto; }
        .sequence-builder { margin-bottom: 1.5rem; }
        .selector-row { display: flex; gap: 1rem; align-items: flex-end; flex-wrap: wrap; }
        .selector-group { display: flex; flex-direction: column; gap: 0.25rem; }
        .selector-label { font-size: 0.75rem; color: var(--text-color-subdued); text-transform: uppercase; font-weight: 600; }
        .selector-input { width: 60px; font-size: 1.25rem; font-weight: 700; text-align: center; padding: 0.5rem; border-radius: 0.5rem; border: 1px solid var(--surface-border); background: var(--surface-input); color: var(--text-color); }
        .btn-swap { padding: 0.5rem 1rem; background: var(--surface-border); color: var(--text-color); border: none; border-radius: 0.5rem; cursor: pointer; font-weight: 600; }
        .btn-swap:hover { opacity: 0.8; }
        .btn-analyze { padding: 0.5rem 1.5rem; background: var(--primary-color); color: #ffffff; border: none; border-radius: 0.5rem; cursor: pointer; font-weight: 600; }
        .btn-analyze:hover { opacity: 0.9; }
        .query-hint { margin-top: 0.5rem; font-size: 0.75rem; color: var(--text-color-subdued); font-family: monospace; }
        .analysis-panel { margin-bottom: 1.5rem; }
        .pattern-summary { display: flex; gap: 1.5rem; margin-bottom: 1.5rem; font-size: 0.875rem; color: var(--text-color-secondary); flex-wrap: wrap; }
        .pattern-label { color: var(--text-color-subdued); font-size: 0.75rem; text-transform: uppercase; }
        .pattern-value { font-weight: 700; color: var(--text-color); }
        .prediction-pod { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1.5rem; }
        .pred-card { padding: 1rem; border-radius: 0.625rem; background: var(--surface-card); border: 1px solid var(--surface-border); text-align: center; }
        .pred-label { font-size: 0.75rem; color: var(--text-color-subdued); text-transform: uppercase; font-weight: 600; margin-bottom: 0.5rem; }
        .pred-value { font-size: 1.5rem; font-weight: 800; color: var(--text-color); }
        .pred-pct { font-size: 0.875rem; color: var(--text-color-secondary); }
        .occurrences-section { margin-bottom: 1.5rem; }
        .occurrences-section h4 { font-size: 1rem; font-weight: 700; color: var(--text-color); margin-bottom: 0.75rem; }
        .timeline-marker { width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; color: #ffffff; }
        .timeline-marker.status-complete { background: #10b981; }
        .timeline-marker.status-pending { background: #94a3b8; }
        .timeline-content { display: flex; gap: 0.5rem; align-items: center; }
        .event-step { display: flex; flex-direction: column; gap: 0.25rem; flex: 1; }
        .step-label { font-size: 0.625rem; color: var(--text-color-subdued); text-transform: uppercase; }
        .event-arrow { font-size: 1rem; color: var(--text-color-subdued); font-weight: 700; }
        .event-result-complete { display: flex; flex-direction: column; gap: 0.25rem; flex: 1; color: #10b981; font-weight: 700; }
        .event-result-pending { display: flex; flex-direction: column; gap: 0.25rem; flex: 1; color: #94a3b8; font-weight: 700; }
        .event-date { font-size: 0.75rem; color: var(--text-color-subdued); }
        .summary-tab { padding: 1rem; border-radius: 0.625rem; background: var(--surface-card); border: 1px solid var(--surface-border); }
        .consecutive-skeleton { height: 500px; margin-top: 2rem; }
    `]
})
export class ConsecutiveLabComponent {
    readonly store = inject(ConsecutiveStore);

    firstValue = '';
    secondValue = '';

    readonly align = 'left';

    constructor() {
        effect(() => {
            this.firstValue = this.store.first();
            this.secondValue = this.store.second();
        });
    }

    onFirstChange(event: Event): void {
        const input = event.target as HTMLInputElement;
        const val = input.value.replace(/\D/g, '').slice(0, 2).padStart(2, '0');
        this.firstValue = val;
        this.store.setFirst(val);
    }

    onSecondChange(event: Event): void {
        const input = event.target as HTMLInputElement;
        const val = input.value.replace(/\D/g, '').slice(0, 2).padStart(2, '0');
        this.secondValue = val;
        this.store.setSecond(val);
    }

    swap(): void {
        const tmp = this.firstValue;
        this.firstValue = this.secondValue;
        this.secondValue = tmp;
        this.store.setFirst(this.firstValue);
        this.store.setSecond(this.secondValue);
    }

    analyze(): void {
        if (this.firstValue && this.secondValue) {
            this.store.analysisResource.reload();
        }
    }

    get data() { return this.store.data() as any; }
}
