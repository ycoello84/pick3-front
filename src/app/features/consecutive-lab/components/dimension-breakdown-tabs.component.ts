import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartModule } from 'primeng/chart';
import { ProgressBarModule } from 'primeng/progressbar';
import { TabsModule } from 'primeng/tabs';
import { ConsecutiveAnalysis, RankingEntry } from '../../../domain/models/consecutive-analysis.model';
import { LayoutService } from '../../../layout/service/layout.service';

const EMPHASIS = '#10b981';
const NEUTRAL = '#94a3b8';

/** Comparativa de las tres dimensiones: número exacto, decenas y unidades. */
@Component({
    selector: 'app-dimension-breakdown-tabs',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, ChartModule, ProgressBarModule, TabsModule],
    template: `
        <div class="card mb-0">
            <div class="font-semibold text-xl mb-4">Desglose estad&iacute;stico del tercer sorteo</div>
            <p-tabs value="exact">
                <p-tablist>
                    <p-tab value="exact">Exacto {{ analysis().exact.sequence }}</p-tab>
                    <p-tab value="decenas">Decenas {{ analysis().decenas.sequence }}</p-tab>
                    <p-tab value="unidades">Unidades {{ analysis().unidades.sequence }}</p-tab>
                </p-tablist>
                <p-tabpanels>
                    <p-tabpanel value="exact">
                        @if (topNumbers().length) {
                            <div class="flex flex-col gap-3">
                                @for (row of topNumbers(); track row.entry.value; let i = $index) {
                                    <div class="flex items-center gap-3">
                                        <span class="w-6 text-muted-color text-sm text-right">{{ i + 1 }}</span>
                                        <a [routerLink]="['/explorer', row.entry.value]" class="w-10 font-bold text-lg text-primary">{{ row.entry.value }}</a>
                                        <p-progressbar class="flex-1" [value]="row.relative" [showValue]="false" [style]="{ height: '0.6rem' }"></p-progressbar>
                                        <span class="w-36 text-sm text-muted-color">{{ row.entry.count }} ({{ row.entry.percentage }}%)</span>
                                    </div>
                                }
                            </div>
                        } @else {
                            <p class="text-muted-color m-0">Esta secuencia exacta nunca tuvo un tercer sorteo. Apóyate en las pestañas de Decenas y Unidades.</p>
                        }
                    </p-tabpanel>
                    <p-tabpanel value="decenas">
                        <p-chart type="bar" [data]="decenasChart()" [options]="chartOptions()" height="320"></p-chart>
                        <small class="text-muted-color">Veces que salió cada decena en D3 tras {{ analysis().decenas.sequence }} (n = {{ analysis().decenas.totalWithNextDraw }}). En verde, las 3 l&iacute;deres.</small>
                    </p-tabpanel>
                    <p-tabpanel value="unidades">
                        <p-chart type="bar" [data]="unidadesChart()" [options]="chartOptions()" height="320"></p-chart>
                        <small class="text-muted-color">Veces que salió cada unidad en D3 tras {{ analysis().unidades.sequence }} (n = {{ analysis().unidades.totalWithNextDraw }}). En verde, las 3 l&iacute;deres.</small>
                    </p-tabpanel>
                </p-tabpanels>
            </p-tabs>
        </div>
    `
})
export class DimensionBreakdownTabsComponent {
    private readonly layout = inject(LayoutService);

    readonly analysis = input.required<ConsecutiveAnalysis>();

    readonly topNumbers = computed(() => {
        const entries = this.analysis().exact.topNumbers;
        const max = entries[0]?.count ?? 0;
        return entries.map((entry) => ({ entry, relative: max > 0 ? Math.round((entry.count / max) * 100) : 0 }));
    });

    readonly decenasChart = computed(() => this.digitChart(this.analysis().decenas.topDecenas, 'Decenas'));
    readonly unidadesChart = computed(() => this.digitChart(this.analysis().unidades.topUnidades, 'Unidades'));

    readonly chartOptions = computed(() => {
        const text = this.layout.isDarkTheme() ? '#cbd5e1' : '#475569';
        const grid = this.layout.isDarkTheme() ? 'rgba(148,163,184,0.2)' : 'rgba(100,116,139,0.15)';
        return {
            indexAxis: 'y' as const,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { beginAtZero: true, ticks: { precision: 0, color: text }, grid: { color: grid } },
                y: { ticks: { color: text }, grid: { display: false } }
            }
        };
    });

    /** Siempre los 10 dígitos (0–9), con 0 donde no salió; las 3 líderes en verde. */
    private digitChart(ranking: RankingEntry[], label: string) {
        const counts = new Map(ranking.map((r) => [r.value, r.count]));
        const labels = Array.from({ length: 10 }, (_, i) => String(i));
        const data = labels.map((d) => counts.get(d) ?? 0);
        const leaders = new Set(
            [...ranking]
                .filter((r) => r.count > 0)
                .sort((a, b) => b.count - a.count)
                .slice(0, 3)
                .map((r) => r.value)
        );
        return {
            labels,
            datasets: [{ label, data, backgroundColor: labels.map((d) => (leaders.has(d) ? EMPHASIS : NEUTRAL)), borderRadius: 4 }]
        };
    }
}
