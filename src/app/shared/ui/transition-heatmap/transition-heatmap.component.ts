import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DigitDetail } from '../../../domain/models/recent-behavior.model';

@Component({
    selector: 'app-transition-heatmap',
    standalone: true,
    imports: [CommonModule, RouterModule],
    template: `
        <div class="transition-heatmap">
            <div class="heatmap-grid">
                <div class="heatmap-cell corner"></div>
                <div *ngFor="let col of columns" class="heatmap-cell heatmap-header">{{ col }}</div>
                <div *ngFor="let row of rows" class="heatmap-row">
                    <div class="heatmap-cell heatmap-header">{{ row }}</div>
                    <button
                        *ngFor="let col of columns"
                        class="heatmap-cell"
                        [class]="'heatmap-intensity-' + intensity(row, col)"
                        (click)="onCellClick(row, col)"
                    >
                        {{ counts(row, col) || 0 }}
                    </button>
                </div>
            </div>
        </div>
    `,
    styles: [`
        .transition-heatmap { display: flex; flex-direction: column; gap: 0.5rem; }
        .heatmap-grid { display: grid; grid-template-columns: 32px repeat(10, 32px); gap: 2px; }
        .heatmap-row { display: contents; }
        .heatmap-cell {
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.625rem;
            font-weight: 600;
            border-radius: 4px;
            color: #ffffff;
            cursor: pointer;
            transition: transform 0.1s;
        }
        .heatmap-cell:active { transform: scale(0.95); }
        .heatmap-header { background: var(--surface-border); color: var(--text-color-subdued); cursor: default; }
        .corner { background: transparent; }
        .heatmap-intensity-0 { background: rgba(100,116,139,0.1); }
        .heatmap-intensity-1 { background: rgba(16,185,129,0.2); }
        .heatmap-intensity-2 { background: rgba(16,185,129,0.4); }
        .heatmap-intensity-3 { background: rgba(16,185,129,0.6); }
        .heatmap-intensity-4 { background: rgba(16,185,129,0.8); }
        .heatmap-intensity-5 { background: #10b981; }
    `]
})
export class TransitionHeatmapComponent {
    @Input({ required: true }) allCounts!: Record<string, number>;
    @Output() cellClick = new EventEmitter<string>();

    readonly rows = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    readonly columns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

    intensity(row: number, col: number): number {
        const count = this.allCounts[`${row}${col}`] || 0;
        if (count === 0) return 0;
        const max = this.maxCount;
        if (max <= 0) return 1;
        // Intensidad relativa al máximo real del número (los umbrales fijos
        // 5/15/30/50 no correspondían a conteos reales, p. ej. máximo 5).
        const ratio = count / max;
        if (ratio < 0.2) return 1;
        if (ratio < 0.4) return 2;
        if (ratio < 0.6) return 3;
        if (ratio < 0.8) return 4;
        return 5;
    }

    get maxCount(): number {
        return Object.values(this.allCounts ?? {}).reduce((acc, c) => Math.max(acc, c), 0);
    }

    counts(row: number, col: number): number | undefined {
        return this.allCounts[`${row}${col}`];
    }

    onCellClick(row: number, col: number): void {
        const terminal = `${row}${col}`;
        this.cellClick.emit(terminal);
    }
}
