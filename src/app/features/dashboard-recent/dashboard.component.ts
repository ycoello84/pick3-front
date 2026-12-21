import { Component, inject, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SelectButtonModule } from 'primeng/selectbutton';
import { InputNumberModule } from 'primeng/inputnumber';
import { TabsModule } from 'primeng/tabs';
import { ChartModule } from 'primeng/chart';
import { TableModule } from 'primeng/table';
import { ChipModule } from 'primeng/chip';
import { SkeletonModule } from 'primeng/skeleton';
import { RecentDaysStore } from './state/recent-days.store';
import { KpiStatCardComponent } from '../../shared/ui/kpi-stat-card/kpi-stat-card.component';
import { ThermalBadgeComponent } from '../../shared/ui/thermal-badge/thermal-badge.component';
import { LotteryBallComponent } from '../../shared/ui/lottery-ball/lottery-ball.component';
import { DrawShiftBadgeComponent } from '../../shared/ui/draw-shift-badge/draw-shift-badge.component';
import { EmptyOrErrorStateComponent } from '../../shared/ui/empty-or-error-state/empty-or-error-state.component';
import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner/loading-spinner.component';
import { PadTwoDigitsPipe, SafeDrawDatePipe } from '../../shared/pipes/format.pipes';
import { RecentDaysSummary } from '../../domain/models/recent-behavior.model';
import { GlobalContextStore } from '../../core/state/global-context.store';

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterModule,
        SelectButtonModule,
        InputNumberModule,
        TabsModule,
        ChartModule,
        TableModule,
        ChipModule,
        SkeletonModule,
        KpiStatCardComponent,
        ThermalBadgeComponent,
        LotteryBallComponent,
        DrawShiftBadgeComponent,
        EmptyOrErrorStateComponent,
        LoadingSpinnerComponent,
        PadTwoDigitsPipe,
        SafeDrawDatePipe
    ],
    template: `
        <div class="dashboard-page">
            <app-empty-or-error-state
                *ngIf="store.error() && !store.data()"
                icon="pi-exclamation-circle"
                title="Error al cargar el dashboard"
                message="No se pudieron obtener los datos de comportamiento reciente."
                actionLabel="Reintentar"
                (onAction)="loadData()"
            ></app-empty-or-error-state>

            <ng-container *ngIf="store.data() && !store.error()">
                <div class="dashboard-controls">
                    <p-selectbutton
                        [options]="dayPresets"
                        [(ngModel)]="selectedDays"
                        (onChange)="onDaysChange($event)"
                    ></p-selectbutton>
                    <p-inputnumber
                        [(ngModel)]="daysInput"
                        [min]="7"
                        [max]="180"
                        inputId="daysWindow"
                        placeholder="Días"
                        (onChange)="onDaysInput()"
                    ></p-inputnumber>
                </div>

                <div class="kpi-row">
                    <app-kpi-stat-card
                        label="Sorteos Analizados"
                        [value]="data.totalDraws"
                        [subtext]="kpi1Subtext"
                        icon="pi-database"
                        iconClass="kpi"
                    ></app-kpi-stat-card>
                    <app-kpi-stat-card
                        label="Número Líder"
                        [value]="data.mostFrequentNumber.number"
                        [subtext]="data.mostFrequentNumber.count + ' salidas (' + data.mostFrequentNumber.percentage + '%)'"
                        icon="pi-trophy"
                        iconClass="kpi"
                    ></app-kpi-stat-card>
                    <app-kpi-stat-card
                        label="Decena Caliente vs Fría"
                        [value]="data.decenas.mostFrequent.number"
                        [subtext]="'HOT: ' + data.decenas.mostFrequent.number + ' | COLD: ' + data.decenas.leastFrequent.number"
                        icon="pi-fire"
                        iconClass="fire"
                    ></app-kpi-stat-card>
                    <app-kpi-stat-card
                        label="Índice de Dobles"
                        [value]="data.doubles.total"
                        [subtext]="data.doubles.percentage + '%'"
                        icon="pi-clone"
                        iconClass="dice"
                    ></app-kpi-stat-card>
                </div>

                <p-tabs value="0">
                    <p-tablist>
                        <p-tab value="0">Decenas</p-tab>
                        <p-tab value="1">Unidades</p-tab>
                    </p-tablist>
                    <p-tabpanels>
                        <p-tabpanel value="0">
                            <div class="thermal-grid">
                                <div
                                    *ngFor="let d of data.decenas.digitsDetail"
                                    class="thermal-card"
                                    (click)="onDigitClick(d.digit, 'decena')"
                                >
                                    <div class="thermal-digit">{{ d.digit | padTwoDigits }}</div>
                                    <app-thermal-badge [status]="d.status"></app-thermal-badge>
                                    <div class="thermal-delay">
                                        <span class="delay-label">Atraso</span>
                                        <span class="delay-value">{{ d.drawsSinceLastSeen }}</span>
                                    </div>
                                    <div class="thermal-last">
                                        Último: {{ d.lastSeenDate | safeDrawDate : 'short' }} {{ d.lastSeenDraw | padTwoDigits }}
                                    </div>
                                </div>
                            </div>
                        </p-tabpanel>
                        <p-tabpanel value="1">
                            <div class="thermal-grid">
                                <div
                                    *ngFor="let u of data.unidades.digitsDetail"
                                    class="thermal-card"
                                    (click)="onDigitClick(u.digit, 'unidad')"
                                >
                                    <div class="thermal-digit">{{ u.digit | padTwoDigits }}</div>
                                    <app-thermal-badge [status]="u.status"></app-thermal-badge>
                                    <div class="thermal-delay">
                                        <span class="delay-label">Atraso</span>
                                        <span class="delay-value">{{ u.drawsSinceLastSeen }}</span>
                                    </div>
                                    <div class="thermal-last">
                                        Último: {{ u.lastSeenDate | safeDrawDate : 'short' }} {{ u.lastSeenDraw | padTwoDigits }}
                                    </div>
                                </div>
                            </div>
                        </p-tabpanel>
                    </p-tabpanels>
                </p-tabs>

                <div class="charts-row">
                    <div class="chart-col">
                        <div class="chart-container">
                            <p-chart
                                type="bar"
                                [data]="decenasUnidadesChartData"
                                [options]="chartOptions"
                                height="350"
                            ></p-chart>
                        </div>
                    </div>
                    <div class="chart-col narrow">
                        <div class="chart-container">
                            <p-chart
                                type="doughnut"
                                [data]="parityChartData"
                                [options]="chartOptions"
                                height="350"
                            ></p-chart>
                        </div>
                    </div>
                </div>

                <div class="doubles-row">
                    <div class="doubles-chip">
                        <span class="doubles-label">Dobles salidos:</span>
                        <p-chip *ngFor="let d of data.doubles.terminals" [label]="d | padTwoDigits"></p-chip>
                    </div>
                </div>

                <div class="timeline-row">
                    <h3 class="section-title">Línea de Tiempo Diaria</h3>
                    <p-table [value]="data.dailyBreakdown" [paginator]="true" [rows]="10">
                        <ng-template pTemplate="header">
                            <tr>
                                <th>Fecha</th>
                                <th>Día</th>
                                <th>Noche</th>
                            </tr>
                        </ng-template>
                        <ng-template pTemplate="body" let-row>
                            <tr>
                                <td>{{ row.date | safeDrawDate : 'short' }}</td>
                                <td>
                                    <div class="draw-cells">
                                        <app-lottery-ball *ngIf="row.dia" [value]="row.dia.number"></app-lottery-ball>
                                        <app-draw-shift-badge *ngIf="row.dia" shift="DIA"></app-draw-shift-badge>
                                    </div>
                                </td>
                                <td>
                                    <div class="draw-cells">
                                        <app-lottery-ball *ngIf="row.noche" [value]="row.noche.number"></app-lottery-ball>
                                        <app-draw-shift-badge *ngIf="row.noche" shift="NOCHE"></app-draw-shift-badge>
                                    </div>
                                </td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>
            </ng-container>

            <p-skeleton *ngIf="store.isLoading()" class="dashboard-skeleton"></p-skeleton>
            <app-loading-spinner
                *ngIf="store.isLoading()"
                [visible]="store.isLoading()"
                message="Cargando comportamiento reciente..."
            ></app-loading-spinner>
        </div>
    `,
    styles: [`
        .dashboard-page { padding: 1.5rem; max-width: 1400px; margin: 0 auto; }
        .dashboard-controls { display: flex; gap: 1rem; align-items: center; margin-bottom: 1.5rem; flex-wrap: wrap; }
        .kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
        .thermal-grid { display: grid; grid-template-columns: repeat(10, 1fr); gap: 0.5rem; margin-bottom: 1.5rem; }
        .thermal-card {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.5rem;
            padding: 0.75rem;
            border-radius: 0.625rem;
            background: var(--surface-card);
            border: 1px solid var(--surface-border);
            cursor: pointer;
            transition: all 0.2s;
        }
        .thermal-card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
        .thermal-digit { font-size: 1.5rem; font-weight: 800; color: var(--text-color); }
        .thermal-delay { font-size: 0.875rem; font-weight: 700; color: var(--text-color-subdued); }
        .delay-label { font-size: 0.625rem; text-transform: uppercase; opacity: 0.7; }
        .delay-value { font-size: 1rem; color: var(--text-color); }
        .thermal-last { font-size: 0.6875rem; color: var(--text-color-subdued); text-align: center; line-height: 1.2; }
        .charts-row { display: grid; grid-template-columns: 2fr 1fr; gap: 1.5rem; margin-bottom: 1.5rem; }
        .chart-container { background: var(--surface-card); border: 1px solid var(--surface-border); border-radius: 0.75rem; padding: 1rem; }
        .chart-col.narrow { max-width: 320px; }
        .doubles-row { margin-bottom: 1.5rem; }
        .doubles-chip { display: flex; align-items: center; gap: 0.5rem; }
        .doubles-label { font-size: 0.875rem; font-weight: 600; color: var(--text-color-subdued); }
        .timeline-row { margin-bottom: 1.5rem; }
        .section-title { font-size: 1.125rem; font-weight: 700; color: var(--text-color); margin-bottom: 0.75rem; }
        .draw-cells { display: flex; gap: 0.375rem; align-items: center; }
        .dashboard-skeleton { height: 400px; margin-top: 2rem; }
    `]
})
export class DashboardComponent {
    readonly store = inject(RecentDaysStore);
    readonly globalContext = inject(GlobalContextStore);

    get data() { return this.store.data() as any; }
    readonly isLoading = this.store.isLoading;

    dayPresets = [
        { label: '7D', value: 7 },
        { label: '15D', value: 15 },
        { label: '30D', value: 30 },
        { label: '60D', value: 60 },
        { label: '90D', value: 90 },
        { label: '180D', value: 180 }
    ];

    selectedDays = 15;
    daysInput = 15;

    constructor() {
        effect(() => {
            this.store.setDaysWindow(this.selectedDays);
        });
    }

    get kpi1Subtext() {
        const d = this.data;
        if (!d) return '';
        const fmt = (v: string) => { try { return new Date(v).toLocaleDateString('es-ES', { year: 'numeric', month: '2-digit', day: '2-digit' }); } catch { return v; } };
        return `${fmt(d.startDate)} → ${fmt(d.endDate)} (${d.daysFound} días)`;
    }

    get decenasUnidadesChartData() {
        const d = this.data;
        if (!d) return { labels: [], datasets: [] };
        const labels = d.decenas.allDecenas.map((x: any) => String(x.decena).padStart(2, '0'));
        return {
            labels,
            datasets: [
                { label: 'Decenas', data: d.decenas.allDecenas.map((x: any) => x.count), backgroundColor: '#3b82f6' },
                { label: 'Unidades', data: d.unidades.allUnidades.map((x: any) => x.count), backgroundColor: '#10b981' }
            ]
        };
    }

    get parityChartData() {
        const d = this.data;
        if (!d) return { labels: [], datasets: [] };
        return {
            labels: ['Decenas Par', 'Decenas Impar', 'Unidades Par', 'Unidades Impar'],
            datasets: [{
                data: [
                    d.decenas.parity.even,
                    d.decenas.parity.odd,
                    d.unidades.parity.even,
                    d.unidades.parity.odd
                ],
                backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444']
            }]
        };
    }

    get chartOptions() {
        return {
            plugins: { legend: { display: true, position: 'bottom' }, title: { display: false } },
            scales: { y: { beginAtZero: true } }
        };
    }

    onDaysChange(event: any): void {
        this.selectedDays = event.value;
        this.daysInput = event.value;
    }

    onDaysInput(): void {
        const val = Number(this.daysInput);
        if (val >= 7 && val <= 180) {
            this.selectedDays = val;
        }
    }

    loadData(): void {
        this.store.summaryResource.reload();
    }

    onDigitClick(digit: number, type: 'decena' | 'unidad'): void {
        void this.store.globalContext.setLastSearchNumber(String(digit).padStart(2, '0'));
    }
}
