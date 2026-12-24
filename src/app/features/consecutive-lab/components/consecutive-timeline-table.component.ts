import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ConsecutiveAnalysis, ConsecutiveDimension } from '../../../domain/models/consecutive-analysis.model';
import { DrawShiftBadgeComponent } from '../../../shared/ui/draw-shift-badge/draw-shift-badge.component';
import { SafeDrawDatePipe } from '../../../shared/pipes/format.pipes';

type DimensionKey = 'exact' | 'decenas' | 'unidades';

/** Evidencia histórica auditable: cada vez que ocurrió la secuencia y qué salió después. */
@Component({
    selector: 'app-consecutive-timeline-table',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, FormsModule, SelectButtonModule, TableModule, TagModule, DrawShiftBadgeComponent, SafeDrawDatePipe],
    template: `
        <div class="card mb-0">
            <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div class="font-semibold text-xl">Evidencia hist&oacute;rica</div>
                <p-selectbutton [options]="options" [ngModel]="dimension()" (ngModelChange)="onDimension($event)" optionLabel="label" optionValue="value" [allowEmpty]="false" size="small"></p-selectbutton>
            </div>

            <p-table [value]="rows()" [paginator]="rows().length > 10" [rows]="10" dataKey="id" [tableStyle]="{ 'min-width': '48rem' }">
                <ng-template #header>
                    <tr>
                        <th style="width: 3rem">#</th>
                        <th>Sorteo 1 (D1)</th>
                        <th>Sorteo 2 (D2)</th>
                        <th>Desenlace (D3)</th>
                    </tr>
                </ng-template>
                <ng-template #body let-row let-index="rowIndex">
                    <tr [class.pending-row]="row.occ.isPending">
                        <td class="text-muted-color">{{ index + 1 }}</td>
                        <td>
                            <ng-container *ngTemplateOutlet="drawCell; context: { $implicit: row.occ.first }"></ng-container>
                        </td>
                        <td>
                            <ng-container *ngTemplateOutlet="drawCell; context: { $implicit: row.occ.second }"></ng-container>
                        </td>
                        <td>
                            @if (row.occ.next) {
                                <ng-container *ngTemplateOutlet="drawCell; context: { $implicit: row.occ.next, highlight: true }"></ng-container>
                            } @else if (row.occ.isPending) {
                                <p-tag severity="info" icon="pi pi-bullseye" value="EN JUEGO AHORA"></p-tag>
                            } @else {
                                <span class="text-muted-color" title="Sin tercer sorteo registrado, o excluido por el filtro de turno">—</span>
                            }
                        </td>
                    </tr>
                </ng-template>
                <ng-template #emptymessage>
                    <tr>
                        <td colspan="4" class="text-center text-muted-color py-6">No hay ocurrencias de esta secuencia en el historial.</td>
                    </tr>
                </ng-template>
            </p-table>
            @if (dimensionData().totalOccurrences > rows().length) {
                <small class="text-muted-color">Mostrando las {{ rows().length }} ocurrencias más recientes de {{ dimensionData().totalOccurrences }}.</small>
            }
        </div>

        <ng-template #drawCell let-d let-highlight="highlight">
            <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-lg">
                    <span class="text-muted-color">{{ d.number.slice(0, -2) }}</span><strong [class.text-primary]="highlight">{{ d.terminal }}</strong>
                </span>
                <app-draw-shift-badge [shift]="d.shift"></app-draw-shift-badge>
                <span class="text-xs text-muted-color">{{ d.date | safeDrawDate }}</span>
            </div>
        </ng-template>
    `,
    styles: [
        `
            .pending-row {
                outline: 2px solid var(--primary-color);
                outline-offset: -2px;
            }
        `
    ]
})
export class ConsecutiveTimelineTableComponent {
    readonly analysis = input.required<ConsecutiveAnalysis>();
    readonly dimension = signal<DimensionKey>('exact');

    readonly options: { label: string; value: DimensionKey }[] = [
        { label: 'Exacto', value: 'exact' },
        { label: 'Decenas', value: 'decenas' },
        { label: 'Unidades', value: 'unidades' }
    ];

    readonly dimensionData = computed<ConsecutiveDimension>(() => this.analysis()[this.dimension()]);

    /** `id` compuesto para que la tabla distinga filas aunque se repita el sorteo base. */
    readonly rows = computed(() => this.dimensionData().occurrences.map((occ) => ({ id: `${occ.first.id}-${occ.second.id}`, occ })));

    onDimension(value: DimensionKey | null): void {
        if (value) this.dimension.set(value);
    }
}
