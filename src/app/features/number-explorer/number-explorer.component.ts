import { Component, inject, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TabsModule } from 'primeng/tabs';
import { ChartModule } from 'primeng/chart';
import { ProgressBarModule } from 'primeng/progressbar';
import { BadgeModule } from 'primeng/badge';
import { SkeletonModule } from 'primeng/skeleton';
import { NumberHistoryStore } from './state/number-history.store';
import { LotteryBallComponent } from '../../shared/ui/lottery-ball/lottery-ball.component';
import { EmptyOrErrorStateComponent } from '../../shared/ui/empty-or-error-state/empty-or-error-state.component';
import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner/loading-spinner.component';
import { TransitionHeatmapComponent } from '../../shared/ui/transition-heatmap/transition-heatmap.component';
import { PadTwoDigitsPipe, SafeDrawDatePipe } from '../../shared/pipes/format.pipes';
import { DrawShiftBadgeComponent } from '../../shared/ui/draw-shift-badge/draw-shift-badge.component';

@Component({
    selector: 'app-number-explorer',
    standalone: true,
    imports: [
        CommonModule,
        RouterModule,
        TabsModule,
        ChartModule,
        ProgressBarModule,
        BadgeModule,
        SkeletonModule,
        LotteryBallComponent,
        EmptyOrErrorStateComponent,
        LoadingSpinnerComponent,
        TransitionHeatmapComponent,
        PadTwoDigitsPipe,
        SafeDrawDatePipe,
        DrawShiftBadgeComponent
    ],
    template: `
        <div class="explorer-page">
            <app-empty-or-error-state
                *ngIf="store.error() && !store.data()"
                icon="pi-exclamation-circle"
                title="Error al cargar el perfil del número"
                message="No se pudo obtener la información del terminal consultado."
                actionLabel="Reintentar"
                (onAction)="store.historyResource.reload()"
            ></app-empty-or-error-state>

            <ng-container *ngIf="store.data() && !store.error()">
                <div class="explorer-header">
                    <div class="terminal-identity">
                        <div class="balls-row">
                            <app-lottery-ball [value]="data.terminal.charAt(0)"></app-lottery-ball>
                            <app-lottery-ball [value]="data.terminal.charAt(1)"></app-lottery-ball>
                        </div>
                        <div class="terminal-info">
                            <h1 class="terminal-number">{{ data.terminal }}</h1>
                            <div class="terminal-meta">
                                <span class="meta-item"><span class="meta-label">Decena:</span> {{ data.decena }}</span>
                                <span class="meta-item"><span class="meta-label">Unidad:</span> {{ data.unidad }}</span>
                                <span class="meta-item"><span class="meta-label">Apariciones:</span> <strong>{{ data.totalOccurrences }}</strong></span>
                                <span class="meta-item"><span class="meta-label">Última fecha:</span> {{ data.lastSeenIsoDate | safeDrawDate : 'long' }}</span>
                            </div>
                            <div class="terminal-links">
                                <span class="link-item" *ngIf="data.lastPrecedingTerminal">
                                    <span class="link-label">Predecesor:</span>
                                    <a [routerLink]="['/explorer', data.lastPrecedingTerminal]" class="link-value">{{ data.lastPrecedingTerminal | padTwoDigits }}</a>
                                </span>
                                <span class="link-item" *ngIf="data.lastFollowingTerminal">
                                    <span class="link-label">Sucesor:</span>
                                    <a [routerLink]="['/explorer', data.lastFollowingTerminal]" class="link-value">{{ data.lastFollowingTerminal | padTwoDigits }}</a>
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <p-tabs value="0">
                    <p-tablist>
                        <p-tab value="0">¿Qué sale DESPUÉS?</p-tab>
                        <p-tab value="1">¿Qué salió ANTES?</p-tab>
                        <p-tab value="2">Heatmap de Transición</p-tab>
                    </p-tablist>
                    <p-tabpanels>
                        <p-tabpanel value="0">
                            <div class="transition-panel">
                                <div class="summary-cards">
                                    <div class="transition-card">
                                        <div class="transition-label">Número más probable</div>
                                        <div class="transition-value">{{ data.nextTransitions.mostFrequentNextNumber.terminal | padTwoDigits }}</div>
                                        <div class="transition-pct">{{ data.nextTransitions.mostFrequentNextNumber.percentage }}%</div>
                                    </div>
                                    <div class="transition-card">
                                        <div class="transition-label">Decena más probable</div>
                                        <div class="transition-value">{{ data.nextTransitions.mostFrequentNextDecena.terminal | padTwoDigits }}</div>
                                        <div class="transition-pct">{{ data.nextTransitions.mostFrequentNextDecena.percentage }}%</div>
                                    </div>
                                    <div class="transition-card">
                                        <div class="transition-label">Unidad más probable</div>
                                        <div class="transition-value">{{ data.nextTransitions.mostFrequentNextUnidad.terminal | padTwoDigits }}</div>
                                        <div class="transition-pct">{{ data.nextTransitions.mostFrequentNextUnidad.percentage }}%</div>
                                    </div>
                                </div>
                                <div class="top10-section">
                                    <h4>Top 10 números siguientes</h4>
                                    <div class="top10-list">
                                        <div *ngFor="let entry of data.nextTransitions.top10Numbers; let i = index" class="top10-item">
                                            <span class="rank">{{ i + 1 }}</span>
                                            <span class="terminal">{{ entry.terminal | padTwoDigits }}</span>
                                            <p-progressbar [value]="entry.percentage" [showValue]="false" styleClass="top10-progress"></p-progressbar>
                                            <span class="count">{{ entry.count }} ({{ entry.percentage }}%)</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </p-tabpanel>
                        <p-tabpanel value="1">
                            <div class="transition-panel">
                                <div class="summary-cards">
                                    <div class="transition-card">
                                        <div class="transition-label">Número más probable</div>
                                        <div class="transition-value">{{ data.previousTransitions.mostFrequentNextNumber.terminal | padTwoDigits }}</div>
                                        <div class="transition-pct">{{ data.previousTransitions.mostFrequentNextNumber.percentage }}%</div>
                                    </div>
                                    <div class="transition-card">
                                        <div class="transition-label">Decena más probable</div>
                                        <div class="transition-value">{{ data.previousTransitions.mostFrequentNextDecena.terminal | padTwoDigits }}</div>
                                        <div class="transition-pct">{{ data.previousTransitions.mostFrequentNextDecena.percentage }}%</div>
                                    </div>
                                    <div class="transition-card">
                                        <div class="transition-label">Unidad más probable</div>
                                        <div class="transition-value">{{ data.previousTransitions.mostFrequentNextUnidad.terminal | padTwoDigits }}</div>
                                        <div class="transition-pct">{{ data.previousTransitions.mostFrequentNextUnidad.percentage }}%</div>
                                    </div>
                                </div>
                                <div class="top10-section">
                                    <h4>Top 10 números anteriores</h4>
                                    <div class="top10-list">
                                        <div *ngFor="let entry of data.previousTransitions.top10Numbers; let i = index" class="top10-item">
                                            <span class="rank">{{ i + 1 }}</span>
                                            <span class="terminal">{{ entry.terminal | padTwoDigits }}</span>
                                            <p-progressbar [value]="entry.percentage" [showValue]="false" styleClass="top10-progress"></p-progressbar>
                                            <span class="count">{{ entry.count }} ({{ entry.percentage }}%)</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </p-tabpanel>
                        <p-tabpanel value="2">
                            <app-transition-heatmap
                                [allCounts]="data.nextTransitions.allCounts"
                                (cellClick)="onCellClick($event)"
                            ></app-transition-heatmap>
                        </p-tabpanel>
                    </p-tabpanels>
                </p-tabs>

                <div class="recent-draws-section">
                    <h3 class="section-title">Últimas 10 apariciones</h3>
                    <div class="recent-draws-grid">
                        <div *ngFor="let draw of data.recentDraws.slice(0, 10)" class="recent-draw-card">
                            <div class="draw-date">{{ draw.drawDate | safeDrawDate : 'short' }}</div>
                            <div class="draw-balls">
                                <app-lottery-ball [value]="draw.centena"></app-lottery-ball>
                                <app-lottery-ball [value]="draw.decena"></app-lottery-ball>
                                <app-lottery-ball [value]="draw.unidad"></app-lottery-ball>
                            </div>
                            <app-draw-shift-badge [shift]="draw.drawType"></app-draw-shift-badge>
                        </div>
                    </div>
                </div>
            </ng-container>

            <p-skeleton *ngIf="store.isLoading()" class="explorer-skeleton"></p-skeleton>
            <app-loading-spinner
                *ngIf="store.isLoading()"
                [visible]="store.isLoading()"
                message="Cargando perfil del número..."
            ></app-loading-spinner>
        </div>
    `,
    styles: [`
        .explorer-page { padding: 1.5rem; max-width: 1200px; margin: 0 auto; }
        .explorer-header { margin-bottom: 1.5rem; }
        .terminal-identity { display: flex; gap: 2rem; align-items: center; }
        .balls-row { display: flex; gap: 0.5rem; }
        .terminal-info { flex: 1; }
        .terminal-number { font-size: 3rem; font-weight: 900; color: var(--text-color); margin: 0; }
        .terminal-meta { display: flex; gap: 1.5rem; margin-top: 0.5rem; font-size: 0.875rem; color: var(--text-color-secondary); flex-wrap: wrap; }
        .meta-label { color: var(--text-color-subdued); font-size: 0.75rem; text-transform: uppercase; }
        .terminal-links { margin-top: 1rem; display: flex; gap: 1.5rem; font-size: 0.875rem; }
        .link-item { display: flex; gap: 0.375rem; align-items: center; }
        .link-label { color: var(--text-color-subdued); font-size: 0.75rem; text-transform: uppercase; }
        .link-value { color: var(--primary-color); font-weight: 600; text-decoration: none; }
        .link-value:hover { text-decoration: underline; }
        .transition-panel { margin-bottom: 1.5rem; }
        .summary-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1.5rem; }
        .transition-card { padding: 1rem; border-radius: 0.625rem; background: var(--surface-card); border: 1px solid var(--surface-border); text-align: center; }
        .transition-label { font-size: 0.75rem; color: var(--text-color-subdued); text-transform: uppercase; font-weight: 600; margin-bottom: 0.5rem; }
        .transition-value { font-size: 1.5rem; font-weight: 800; color: var(--text-color); }
        .transition-pct { font-size: 0.875rem; color: var(--text-color-secondary); }
        .top10-section { margin-bottom: 1.5rem; }
        .top10-section h4 { font-size: 1rem; font-weight: 700; color: var(--text-color); margin-bottom: 0.75rem; }
        .top10-list { display: flex; flex-direction: column; gap: 0.375rem; }
        .top10-item { display: flex; align-items: center; gap: 0.75rem; }
        .rank { width: 24px; font-size: 0.75rem; color: var(--text-color-subdued); font-weight: 600; }
        .terminal { font-weight: 700; min-width: 32px; }
        .top10-progress { flex: 1; height: 8px; border-radius: 4px; }
        .count { font-size: 0.75rem; color: var(--text-color-subdued); min-width: 60px; }
        .recent-draws-section { margin-top: 2rem; }
        .section-title { font-size: 1.125rem; font-weight: 700; color: var(--text-color); margin-bottom: 0.75rem; }
        .recent-draws-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 0.75rem; }
        .recent-draw-card { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; padding: 0.75rem; border-radius: 0.5rem; background: var(--surface-card); border: 1px solid var(--surface-border); }
        .draw-date { font-size: 0.75rem; color: var(--text-color-subdued); }
        .draw-balls { display: flex; gap: 0.375rem; }
        .explorer-skeleton { height: 500px; margin-top: 2rem; }
    `]
})
export class NumberExplorerComponent {
    readonly store = inject(NumberHistoryStore);

    get data() { return this.store.data() as any; }

    onCellClick(terminal: string): void {
        // Cell click handler for heatmap drilldown
    }
}
