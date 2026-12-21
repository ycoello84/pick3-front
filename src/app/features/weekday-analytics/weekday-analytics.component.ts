import { Component, inject, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TabsModule } from 'primeng/tabs';
import { ChartModule } from 'primeng/chart';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { DaySummaryStore } from './state/day-summary.store';
import { LotteryBallComponent } from '../../shared/ui/lottery-ball/lottery-ball.component';
import { DrawShiftBadgeComponent } from '../../shared/ui/draw-shift-badge/draw-shift-badge.component';
import { EmptyOrErrorStateComponent } from '../../shared/ui/empty-or-error-state/empty-or-error-state.component';
import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner/loading-spinner.component';
import { PadTwoDigitsPipe, SafeDrawDatePipe } from '../../shared/pipes/format.pipes';

const DAYS = [
    { label: 'Lunes', value: 'lunes' },
    { label: 'Martes', value: 'martes' },
    { label: 'Miércoles', value: 'miercoles' },
    { label: 'Jueves', value: 'jueves' },
    { label: 'Viernes', value: 'viernes' },
    { label: 'Sábado', value: 'sabado' },
    { label: 'Domingo', value: 'domingo' }
];

@Component({
    selector: 'app-weekday-analytics',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterModule,
        SelectButtonModule,
        TabsModule,
        ChartModule,
        ProgressBarModule,
        SkeletonModule,
        LotteryBallComponent,
        DrawShiftBadgeComponent,
        EmptyOrErrorStateComponent,
        LoadingSpinnerComponent,
        PadTwoDigitsPipe,
        SafeDrawDatePipe
    ],
    template: `
        <div class="weekday-page">
            <app-empty-or-error-state
                *ngIf="store.error() && !store.data()"
                icon="pi-exclamation-circle"
                title="Error al cargar la analítica por día"
                message="No se pudieron obtener los datos del día seleccionado."
                actionLabel="Reintentar"
                (onAction)="store.summaryResource.reload()"
            ></app-empty-or-error-state>

            <div class="day-controls">
                <p-selectbutton
                    [options]="DAYS"
                    [(ngModel)]="selectedDay"
                    (onChange)="onDayChange($event)"
                ></p-selectbutton>
            </div>

            <ng-container *ngIf="store.data() && !store.error()">
                <div class="day-summary">
                    <div class="summary-item">
                        <span class="summary-label">Total Sorteos</span>
                        <span class="summary-value">{{ data.totalDraws }}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Número Rey</span>
                        <span class="summary-value">{{ data.topNumbers[0]?.terminal | padTwoDigits }}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Decena Líder</span>
                        <span class="summary-value">{{ data.topDecenas[0]?.terminal | padTwoDigits }}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Unidad Líder</span>
                        <span class="summary-value">{{ data.topUnidades[0]?.terminal | padTwoDigits }}</span>
                    </div>
                </div>

                <div class="charts-row">
                    <div class="chart-col">
                        <div class="chart-container">
                            <p-chart
                                type="bar"
                                [data]="topNumbersChartData"
                                [options]="chartOptions"
                                height="300"
                            ></p-chart>
                        </div>
                    </div>
                    <div class="chart-col">
                        <div class="chart-container">
                            <p-chart
                                type="bar"
                                [data]="decenasChartData"
                                [options]="chartOptions"
                                height="300"
                            ></p-chart>
                        </div>
                    </div>
                </div>

                <div class="rankings-row">
                    <div class="ranking-col">
                        <h4>Top 10 Números</h4>
                        <div class="ranking-list">
                            <div *ngFor="let entry of data.topNumbers; let i = index" class="ranking-item">
                                <span class="rank">{{ i + 1 }}</span>
                                <span class="terminal">{{ entry.terminal | padTwoDigits }}</span>
                                <p-progressbar [value]="entry.percentage" [showValue]="false"></p-progressbar>
                                <span class="count">{{ entry.count }} ({{ entry.percentage }}%)</span>
                            </div>
                        </div>
                    </div>
                    <div class="ranking-col">
                        <h4>Últimas 10 tiradas</h4>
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
                </div>
            </ng-container>

            <p-skeleton *ngIf="store.isLoading()" class="weekday-skeleton"></p-skeleton>
            <app-loading-spinner
                *ngIf="store.isLoading()"
                [visible]="store.isLoading()"
                message="Cargando analítica del día..."
            ></app-loading-spinner>
        </div>
    `,
    styles: [`
        .weekday-page { padding: 1.5rem; max-width: 1200px; margin: 0 auto; }
        .day-controls { margin-bottom: 1.5rem; }
        .day-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
        .summary-item { padding: 1rem; border-radius: 0.625rem; background: var(--surface-card); border: 1px solid var(--surface-border); text-align: center; }
        .summary-label { font-size: 0.75rem; color: var(--text-color-subdued); text-transform: uppercase; font-weight: 600; display: block; margin-bottom: 0.25rem; }
        .summary-value { font-size: 1.5rem; font-weight: 800; color: var(--text-color); }
        .charts-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 1.5rem; }
        .chart-container { background: var(--surface-card); border: 1px solid var(--surface-border); border-radius: 0.75rem; padding: 1rem; }
        .rankings-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
        .ranking-col h4 { font-size: 1rem; font-weight: 700; color: var(--text-color); margin-bottom: 0.75rem; }
        .ranking-list { display: flex; flex-direction: column; gap: 0.375rem; }
        .ranking-item { display: flex; align-items: center; gap: 0.75rem; }
        .rank { width: 24px; font-size: 0.75rem; color: var(--text-color-subdued); font-weight: 600; }
        .terminal { font-weight: 700; min-width: 32px; }
        .count { font-size: 0.75rem; color: var(--text-color-subdued); min-width: 60px; }
        .recent-draws-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 0.75rem; }
        .recent-draw-card { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; padding: 0.75rem; border-radius: 0.5rem; background: var(--surface-card); border: 1px solid var(--surface-border); }
        .draw-date { font-size: 0.75rem; color: var(--text-color-subdued); }
        .draw-balls { display: flex; gap: 0.375rem; }
        .weekday-skeleton { height: 500px; margin-top: 2rem; }
    `]
})
export class WeekdayAnalyticsComponent {
    readonly store = inject(DaySummaryStore);
    readonly isLoading = this.store.isLoading;

    readonly DAYS = DAYS;
    selectedDay = 'lunes';

    get data() { return this.store.data() as any; }

    constructor() {
        effect(() => {
            this.selectedDay = this.store.day();
        });
    }

    onDayChange(event: any): void {
        this.selectedDay = event.value;
        this.store.setDay(event.value);
    }

    get topNumbersChartData() {
        const d = this.data as any;
        if (!d) return { labels: [], datasets: [] };
        return {
            labels: d.topNumbers.map((x: any) => String(x.terminal).padStart(2, '0')),
            datasets: [{
                label: 'Frecuencia',
                data: d.topNumbers.map((x: any) => x.count),
                backgroundColor: '#3b82f6'
            }]
        };
    }

    get decenasChartData() {
        const d = this.data as any;
        if (!d) return { labels: [], datasets: [] };
        return {
            labels: d.topDecenas.map((x: any) => String(x.terminal).padStart(2, '0')),
            datasets: [{
                label: 'Frecuencia',
                data: d.topDecenas.map((x: any) => x.count),
                backgroundColor: '#10b981'
            }]
        };
    }

    get chartOptions() {
        return {
            plugins: { legend: { display: false }, title: { display: false } },
            scales: { y: { beginAtZero: true } }
        };
    }
}
