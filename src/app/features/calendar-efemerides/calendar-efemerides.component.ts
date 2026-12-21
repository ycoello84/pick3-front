import { Component, inject, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SelectButtonModule } from 'primeng/selectbutton';
import { InputNumberModule } from 'primeng/inputnumber';
import { TabsModule } from 'primeng/tabs';
import { ChartModule } from 'primeng/chart';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { DateSummaryStore } from './state/date-summary.store';
import { LotteryBallComponent } from '../../shared/ui/lottery-ball/lottery-ball.component';
import { DrawShiftBadgeComponent } from '../../shared/ui/draw-shift-badge/draw-shift-badge.component';
import { EmptyOrErrorStateComponent } from '../../shared/ui/empty-or-error-state/empty-or-error-state.component';
import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner/loading-spinner.component';
import { PadTwoDigitsPipe, SafeDrawDatePipe } from '../../shared/pipes/format.pipes';

const QUERY_TYPES = [
    { label: 'Efeméride Exacta (Mes + Día)', value: 'MONTH_AND_DAY' as const },
    { label: 'Comportamiento Mensual', value: 'MONTH_ONLY' as const },
    { label: 'Día del Mes', value: 'DAY_ONLY' as const }
];

type QueryType = 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY';

@Component({
    selector: 'app-calendar-efemerides',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterModule,
        SelectButtonModule,
        InputNumberModule,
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
        <div class="calendar-page">
            <app-empty-or-error-state
                *ngIf="store.error() && !store.data()"
                icon="pi-exclamation-circle"
                title="Error al cargar las efemérides"
                message="No se pudieron obtener los datos del calendario seleccionado."
                actionLabel="Reintentar"
                (onAction)="store.summaryResource.reload()"
            ></app-empty-or-error-state>

            <div class="calendar-controls">
                <div class="control-group">
                    <label class="control-label">Tipo de consulta</label>
                    <p-selectbutton
                        [options]="QUERY_TYPES"
                        [(ngModel)]="selectedQueryType"
                        (onChange)="onQueryTypeChange($event)"
                    ></p-selectbutton>
                </div>
                <div class="control-group">
                    <label class="control-label">Mes</label>
                    <p-inputnumber
                        [(ngModel)]="selectedMes"
                        [min]="1"
                        [max]="12"
                        inputId="mesSelector"
                    ></p-inputnumber>
                </div>
                <div class="control-group">
                    <label class="control-label">Día</label>
                    <p-inputnumber
                        [(ngModel)]="selectedDia"
                        [min]="1"
                        [max]="maxDay"
                        inputId="diaSelector"
                    ></p-inputnumber>
                </div>
            </div>

            <ng-container *ngIf="store.data() && !store.error()">
                <div class="summary-info">
                    <span class="info-chip">{{ data.queryType }}</span>
                    <span class="info-chip">{{ data.totalDraws }} sorteos</span>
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
                        <h4>Top Números</h4>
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

            <p-skeleton *ngIf="store.isLoading()" class="calendar-skeleton"></p-skeleton>
            <app-loading-spinner
                *ngIf="store.isLoading()"
                [visible]="store.isLoading()"
                message="Cargando efemérides..."
            ></app-loading-spinner>
        </div>
    `,
    styles: [`
        .calendar-page { padding: 1.5rem; max-width: 1200px; margin: 0 auto; }
        .calendar-controls { display: flex; gap: 1.5rem; align-items: flex-end; flex-wrap: wrap; margin-bottom: 1.5rem; }
        .control-group { display: flex; flex-direction: column; gap: 0.25rem; }
        .control-label { font-size: 0.75rem; color: var(--text-color-subdued); text-transform: uppercase; font-weight: 600; }
        .summary-info { display: flex; gap: 1rem; margin-bottom: 1.5rem; flex-wrap: wrap; }
        .info-chip { padding: 0.25rem 0.75rem; border-radius: 1rem; background: var(--surface-light); color: var(--text-color); font-size: 0.875rem; font-weight: 600; }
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
        .calendar-skeleton { height: 500px; margin-top: 2rem; }
    `]
})
export class CalendarEfemeridesComponent {
    readonly store = inject(DateSummaryStore);
    readonly isLoading = this.store.isLoading;

    readonly QUERY_TYPES = QUERY_TYPES;
    selectedQueryType = 'MONTH_AND_DAY' as QueryType;
    selectedMes = new Date().getMonth() + 1;
    selectedDia = new Date().getDate();

    get data() { return this.store.data() as any; }

    constructor() {
        effect(() => {
            this.selectedMes = this.store.mes();
            this.selectedDia = this.store.dia();
            this.selectedQueryType = this.store.queryType();
        });
    }

    get maxDay(): number {
        return this.store.maxDayForMonth(this.selectedMes);
    }

    onQueryTypeChange(event: any): void {
        this.selectedQueryType = event.value;
        this.store.setQueryType(event.value);
    }

    onMesChange(): void {
        this.store.setMes(this.selectedMes);
        // Clamp dia to max for new month
        const max = this.store.maxDayForMonth(this.selectedMes);
        if (this.selectedDia > max) {
            this.selectedDia = max;
            this.store.setDia(max);
        }
    }

    onDiaChange(): void {
        this.store.setDia(this.selectedDia);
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
