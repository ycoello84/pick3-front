import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TagModule } from 'primeng/tag';
import { ConsecutiveAnalysis, RankingEntry, SampleConfidence } from '../../../domain/models/consecutive-analysis.model';
import { confidenceMeta } from '../consecutive-lab.utils';

interface Kpi {
    key: string;
    label: string;
    icon: string;
    entry: RankingEntry | null;
    sample: number;
    confidence: SampleConfidence;
    /** Cómo se muestra el valor (la decena/unidad se pinta como un solo dígito). */
    display: string;
}

/** Panel ejecutivo: qué es lo más probable en D3 y con cuánta confianza. */
@Component({
    selector: 'app-decision-convergence-panel',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, TagModule],
    template: `
        <div class="grid grid-cols-12 gap-8">
            @for (kpi of kpis(); track kpi.key) {
                <div class="col-span-12 md:col-span-6 xl:col-span-3">
                    <div class="card mb-0 h-full">
                        <div class="flex justify-between mb-4">
                            <div>
                                <span class="block text-muted-color font-medium mb-3">{{ kpi.label }}</span>
                                <div class="text-surface-900 dark:text-surface-0 font-bold text-4xl leading-none">{{ kpi.display }}</div>
                            </div>
                            <div class="flex items-center justify-center bg-emerald-100 dark:bg-emerald-400/10 rounded-border" style="width: 2.5rem; height: 2.5rem">
                                <i [class]="'pi ' + kpi.icon + ' text-emerald-500 text-xl!'"></i>
                            </div>
                        </div>
                        @if (kpi.entry; as e) {
                            <div class="mb-3">
                                <span class="text-primary font-medium">{{ e.percentage }}%</span>
                                <span class="text-muted-color"> · salió {{ e.count }} de {{ kpi.sample }}</span>
                            </div>
                        } @else {
                            <div class="mb-3 text-muted-color">Sin antecedentes con un tercer sorteo</div>
                        }
                        <p-tag [severity]="meta(kpi).severity" [value]="meta(kpi).label" [title]="meta(kpi).hint"></p-tag>
                    </div>
                </div>
            }

            <div class="col-span-12 md:col-span-6 xl:col-span-3">
                <div class="card mb-0 h-full">
                    <span class="block text-muted-color font-medium mb-3">Terminales recomendados (convergencia)</span>
                    @if (topCandidates().length) {
                        <div class="flex flex-wrap gap-2">
                            @for (c of topCandidates(); track c.terminal) {
                                <a
                                    [routerLink]="['/explorer', c.terminal]"
                                    class="candidate"
                                    [class.candidate-triple]="c.isTripleMatch"
                                    [title]="'Decena ' + c.decena + ': ' + c.decenaPercentage + '% · Unidad ' + c.unidad + ': ' + c.unidadPercentage + '% · Exacto: ' + c.exactPercentage + '% · Puntaje ' + c.score"
                                >
                                    @if (c.isTripleMatch) {
                                        <i class="pi pi-star-fill text-yellow-500"></i>
                                    }
                                    <span class="font-bold text-xl">{{ c.terminal }}</span>
                                    <span class="text-xs text-muted-color">{{ c.score }}</span>
                                </a>
                            }
                        </div>
                        <small class="block mt-3 text-muted-color"><i class="pi pi-star-fill text-yellow-500 mr-1"></i>Triple convergencia: líder en decena, en unidad y con antecedente exacto.</small>
                    } @else {
                        <span class="text-muted-color">Sin candidatos: no hay antecedentes con tercer sorteo para esta secuencia.</span>
                    }
                </div>
            </div>
        </div>
    `,
    styles: [
        `
            .candidate {
                display: inline-flex;
                align-items: center;
                gap: 0.4rem;
                padding: 0.35rem 0.75rem;
                border-radius: 999px;
                border: 1px solid var(--surface-border);
                background: var(--surface-ground);
                color: var(--text-color);
                text-decoration: none;
                transition: border-color 0.15s;
            }
            .candidate:hover {
                border-color: var(--primary-color);
            }
            .candidate-triple {
                border-color: #eab308;
            }
        `
    ]
})
export class DecisionConvergencePanelComponent {
    readonly analysis = input.required<ConsecutiveAnalysis>();

    readonly kpis = computed<Kpi[]>(() => {
        const a = this.analysis();
        return [
            {
                key: 'decena',
                label: 'Decena dominante para D3',
                icon: 'pi-sort-numeric-up',
                entry: a.decenas.mostFrequentDecena,
                sample: a.decenas.totalWithNextDraw,
                confidence: a.sampleConfidence.decena,
                display: a.decenas.mostFrequentDecena?.value ?? '—'
            },
            {
                key: 'unidad',
                label: 'Unidad dominante para D3',
                icon: 'pi-sort-numeric-down',
                entry: a.unidades.mostFrequentUnidad,
                sample: a.unidades.totalWithNextDraw,
                confidence: a.sampleConfidence.unidad,
                display: a.unidades.mostFrequentUnidad?.value ?? '—'
            },
            {
                key: 'exact',
                label: `Número exacto tras ${a.firstNumber} → ${a.secondNumber}`,
                icon: 'pi-bullseye',
                entry: a.exact.mostFrequentNumber,
                sample: a.exact.totalWithNextDraw,
                confidence: a.sampleConfidence.exact,
                display: a.exact.mostFrequentNumber?.value ?? '—'
            }
        ];
    });

    readonly topCandidates = computed(() => this.analysis().candidates.slice(0, 5));

    meta(kpi: Kpi) {
        return confidenceMeta(kpi.confidence, kpi.sample);
    }
}
