import { Component, Input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TransitionSummary } from '../../../domain/models/number-history.model';
import { PadTwoDigitsPipe } from '../../../shared/pipes/format.pipes';

@Component({
    selector: 'app-number-transition-panel',
    standalone: true,
    imports: [CommonModule, RouterLink, PadTwoDigitsPipe],
    template: `
        <div class="transition-panel" *ngIf="summary">
            <h4 class="panel-title">{{ title }}</h4>

            <div class="summary-cards">
                <div class="transition-card" *ngFor="let card of cards()">
                    <div class="transition-label">{{ card.label }}</div>
                    @if (card.entry) {
                        <a class="transition-value" [routerLink]="['/explorer', card.entry.terminal]">
                            {{ card.entry.terminal | padTwoDigits }}
                        </a>
                        <div class="transition-pct">{{ card.entry.count }} veces ({{ card.entry.percentage }}%)</div>
                    } @else {
                        <div class="transition-value">Sin datos</div>
                    }
                </div>
            </div>

            <div class="top10-section">
                <h5 class="top10-title">Top números (más frecuentes)</h5>
                @if (topNumbers.length === 0) {
                    <div class="no-data">Sin datos</div>
                } @else {
                    <div class="top10-list">
                        @for (entry of topNumbers(); track entry.terminal; let i = $index) {
                            <a class="top10-item" [routerLink]="['/explorer', entry.terminal]">
                                <span class="rank">{{ i + 1 }}</span>
                                <span class="terminal">{{ entry.terminal | padTwoDigits }}</span>
                                <span class="top10-bar-track">
                                    <span class="top10-bar-fill" [style.width.%]="barWidth(entry.count)"></span>
                                </span>
                                <span class="count">{{ entry.count }} ({{ entry.percentage }}%)</span>
                            </a>
                        }
                    </div>
                }
            </div>

            <div class="digit-rankings">
                <div class="digit-ranking">
                    <h5 class="top10-title">Decenas más frecuentes</h5>
                    @if (sortedDecenas.length === 0) {
                        <div class="no-data">Sin datos</div>
                    } @else {
                        @for (entry of sortedDecenas(); track entry.terminal) {
                            <div class="digit-row">
                                <span class="terminal">{{ entry.terminal }}</span>
                                <span class="top10-bar-track">
                                    <span class="top10-bar-fill" [style.width.%]="barWidth(entry.count)"></span>
                                </span>
                                <span class="count">{{ entry.count }} ({{ entry.percentage }}%)</span>
                            </div>
                        }
                    }
                </div>
                <div class="digit-ranking">
                    <h5 class="top10-title">Unidades más frecuentes</h5>
                    @if (sortedUnidades.length === 0) {
                        <div class="no-data">Sin datos</div>
                    } @else {
                        @for (entry of sortedUnidades(); track entry.terminal) {
                            <div class="digit-row">
                                <span class="terminal">{{ entry.terminal }}</span>
                                <span class="top10-bar-track">
                                    <span class="top10-bar-fill" [style.width.%]="barWidth(entry.count)"></span>
                                </span>
                                <span class="count">{{ entry.count }} ({{ entry.percentage }}%)</span>
                            </div>
                        }
                    }
                </div>
            </div>
        </div>
    `,
    styles: [
        `
            .transition-panel {
                display: flex;
                flex-direction: column;
                gap: 1rem;
            }
            .panel-title {
                font-size: 1rem;
                font-weight: 700;
                color: var(--text-color);
                margin: 0;
            }
            .summary-cards {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
                gap: 1rem;
            }
            .transition-card {
                padding: 1rem;
                border-radius: 0.625rem;
                background: var(--surface-card);
                border: 1px solid var(--surface-border);
                text-align: center;
            }
            .transition-label {
                font-size: 0.75rem;
                color: var(--text-color-secondary);
                text-transform: uppercase;
                font-weight: 600;
                margin-bottom: 0.5rem;
            }
            .transition-value {
                font-size: 1.5rem;
                font-weight: 800;
                color: var(--primary-color);
                text-decoration: none;
            }
            a.transition-value:hover {
                text-decoration: underline;
            }
            .transition-pct {
                font-size: 0.875rem;
                color: var(--text-color-secondary);
            }
            .top10-title {
                font-size: 0.875rem;
                font-weight: 700;
                color: var(--text-color);
                margin: 0 0 0.5rem 0;
            }
            .top10-list {
                display: flex;
                flex-direction: column;
                gap: 0.375rem;
            }
            .top10-item {
                display: flex;
                align-items: center;
                gap: 0.75rem;
                text-decoration: none;
                color: var(--text-color);
            }
            .top10-item:hover .terminal {
                text-decoration: underline;
            }
            .rank {
                width: 24px;
                font-size: 0.75rem;
                color: var(--text-color-secondary);
                font-weight: 600;
            }
            .terminal {
                font-weight: 700;
                min-width: 32px;
            }
            .top10-bar-track {
                flex: 1;
                height: 8px;
                border-radius: 4px;
                background: var(--surface-border);
                overflow: hidden;
            }
            .top10-bar-fill {
                display: block;
                height: 100%;
                border-radius: 4px;
                background: var(--primary-color);
            }
            .count {
                font-size: 0.75rem;
                color: var(--text-color-secondary);
                min-width: 90px;
                text-align: right;
            }
            .digit-rankings {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 1.5rem;
            }
            .digit-row {
                display: flex;
                align-items: center;
                gap: 0.75rem;
                margin-bottom: 0.25rem;
            }
            .no-data {
                font-size: 0.875rem;
                color: var(--text-color-secondary);
                font-style: italic;
            }
            @media (max-width: 768px) {
                .digit-rankings {
                    grid-template-columns: 1fr;
                }
            }
        `
    ]
})
export class NumberTransitionPanelComponent {
    @Input({ required: true }) summary!: TransitionSummary;
    @Input() title = '';

    readonly topNumbers = computed(() => this.summary?.topNumbers ?? []);
    readonly sortedDecenas = computed(() => [...(this.summary?.topDecenas ?? [])].sort((a, b) => Number(a.terminal) - Number(b.terminal)));
    readonly sortedUnidades = computed(() => [...(this.summary?.topUnidades ?? [])].sort((a, b) => Number(a.terminal) - Number(b.terminal)));

    readonly cards = computed(() => [
        { label: 'Número más frecuente', entry: this.summary?.mostFrequentNumber ?? null },
        { label: 'Decena más frecuente', entry: this.summary?.mostFrequentDecena ?? null },
        { label: 'Unidad más frecuente', entry: this.summary?.mostFrequentUnidad ?? null }
    ]);

    /** Escala la barra respecto al primero; el texto conserva el porcentaje real. */
    barWidth(count: number): number {
        const top = this.topNumbers()[0]?.count ?? 0;
        if (top <= 0) return 0;
        return Math.max(4, Math.round((count / top) * 100));
    }
}
