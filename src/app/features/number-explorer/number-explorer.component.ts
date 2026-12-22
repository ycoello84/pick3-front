import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TabsModule } from 'primeng/tabs';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { SkeletonModule } from 'primeng/skeleton';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { IconFieldModule } from 'primeng/iconfield';
import { NumberHistoryStore } from './state/number-history.store';
import { NumberTransitionPanelComponent } from './components/number-transition-panel.component';
import { SyncStore } from '../../core/state/sync.store';
import { LotteryBallComponent } from '../../shared/ui/lottery-ball/lottery-ball.component';
import { EmptyOrErrorStateComponent } from '../../shared/ui/empty-or-error-state/empty-or-error-state.component';
import { TransitionHeatmapComponent } from '../../shared/ui/transition-heatmap/transition-heatmap.component';
import { PadTwoDigitsPipe, SafeDrawDatePipe } from '../../shared/pipes/format.pipes';
import { DrawShiftBadgeComponent } from '../../shared/ui/draw-shift-badge/draw-shift-badge.component';

@Component({
    selector: 'app-number-explorer',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterModule,
        TabsModule,
        TableModule,
        TagModule,
        SkeletonModule,
        ButtonModule,
        InputTextModule,
        IconFieldModule,
        NumberTransitionPanelComponent,
        LotteryBallComponent,
        EmptyOrErrorStateComponent,
        TransitionHeatmapComponent,
        PadTwoDigitsPipe,
        SafeDrawDatePipe,
        DrawShiftBadgeComponent
    ],
    template: `
        <div class="explorer-page">
            <div class="explorer-search card">
                <p-iconfield iconPosition="left">
                    <i class="pi pi-search"></i>
                    <input pInputText type="text" [(ngModel)]="searchNumber" (keydown.enter)="onSearch()" placeholder="Número de 1 a 3 dígitos" maxlength="3" aria-label="Número a consultar" />
                </p-iconfield>
                <p-button label="Último número" icon="pi pi-history" size="small" [rounded]="true" (onClick)="onLatest()" />
            </div>

            @if (store.isLoading()) {
                <div class="explorer-skeletons">
                    <p-skeleton height="6rem" />
                    <p-skeleton height="14rem" />
                    <p-skeleton height="10rem" />
                </div>
            } @else if (isBadRequest) {
                <app-empty-or-error-state icon="pi-exclamation-triangle" title="Número no válido" [message]="'No se encontró el historial de «' + routeNumber() + '». Usa de 1 a 3 dígitos numéricos.'"></app-empty-or-error-state>
            } @else if (store.error()) {
                <app-empty-or-error-state
                    icon="pi-exclamation-circle"
                    title="Error al cargar el perfil del número"
                    message="No se pudo obtener la información del terminal consultado."
                    actionLabel="Reintentar"
                    (onAction)="store.historyResource.reload()"
                ></app-empty-or-error-state>
            } @else if (!store.data()) {
                <app-empty-or-error-state
                    icon="pi-inbox"
                    title="Aún no hay tiradas"
                    message="La base de datos no tiene sorteos guardados. Actualiza las tiradas para empezar."
                    actionLabel="Actualizar"
                    (onAction)="sync.start()"
                ></app-empty-or-error-state>
            } @else if (store.data()!.totalOccurrences === 0) {
                <app-empty-or-error-state icon="pi-hashtag" title="Este número no tiene apariciones" [message]="'El terminal ' + store.data()!.terminal + ' no aparece en ninguna tirada registrada.'"></app-empty-or-error-state>
            } @else {
                @let data = store.data()!;
                <div class="explorer-header card">
                    <div class="terminal-identity">
                        <div class="balls-row">
                            <app-lottery-ball [value]="data.terminal.charAt(0)"></app-lottery-ball>
                            <app-lottery-ball [value]="data.terminal.charAt(1)"></app-lottery-ball>
                        </div>
                        <div class="terminal-info">
                            <div class="terminal-title-row">
                                <h1 class="terminal-number">{{ data.terminal }}</h1>
                                @if (store.isLatest()) {
                                    <p-tag value="Última tirada" severity="info" />
                                }
                            </div>
                            <div class="terminal-meta">
                                <span class="meta-item"><span class="meta-label">Decena:</span> {{ data.decena }}</span>
                                <span class="meta-item"><span class="meta-label">Unidad:</span> {{ data.unidad }}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="stat-cards">
                    <div class="stat-card card">
                        <div class="stat-label">Apariciones</div>
                        <div class="stat-value">{{ data.totalOccurrences }}</div>
                    </div>
                    <div class="stat-card card">
                        <div class="stat-label">Última fecha</div>
                        <div class="stat-value small">{{ data.lastSeenIsoDate | safeDrawDate: 'long' }}</div>
                    </div>
                    <div class="stat-card card">
                        <div class="stat-label">Anterior</div>
                        @if (data.lastPrecedingTerminal) {
                            <a class="stat-value small" [routerLink]="['/explorer', data.lastPrecedingTerminal]">
                                {{ data.lastPrecedingTerminal | padTwoDigits }}
                            </a>
                        } @else {
                            <div class="stat-value small muted">—</div>
                        }
                    </div>
                    <div class="stat-card card">
                        <div class="stat-label">Siguiente</div>
                        @if (data.lastFollowingTerminal) {
                            <a class="stat-value small" [routerLink]="['/explorer', data.lastFollowingTerminal]">
                                {{ data.lastFollowingTerminal | padTwoDigits }}
                            </a>
                        } @else {
                            <div class="stat-value small muted">—</div>
                        }
                    </div>
                </div>

                <div class="card explorer-tabs">
                    <p-tabs>
                        <p-tablist>
                            <p-tab value="after">Después</p-tab>
                            <p-tab value="before">Antes</p-tab>
                            <p-tab value="heatmap">Heatmap</p-tab>
                        </p-tablist>
                        <p-tabpanels>
                            <p-tabpanel value="after">
                                <app-number-transition-panel [summary]="data.nextTransitions" title="¿Qué salió después?"></app-number-transition-panel>
                            </p-tabpanel>
                            <p-tabpanel value="before">
                                <app-number-transition-panel [summary]="data.previousTransitions" title="¿Qué salió antes?"></app-number-transition-panel>
                            </p-tabpanel>
                            <p-tabpanel value="heatmap">
                                <app-transition-heatmap [allCounts]="data.nextTransitions.allCounts" (cellClick)="onCellClick($event)"></app-transition-heatmap>
                            </p-tabpanel>
                        </p-tabpanels>
                    </p-tabs>
                </div>

                <div class="recent-draws-section card">
                    <h3 class="section-title">Últimas apariciones</h3>
                    <p-table [value]="data.recentDraws" responsiveLayout="scroll">
                        <ng-template pTemplate="header">
                            <tr>
                                <th>Fecha</th>
                                <th>Turno</th>
                                <th>Fijo</th>
                                <th>Corrido</th>
                            </tr>
                        </ng-template>
                        <ng-template pTemplate="body" let-draw>
                            <tr>
                                <td>{{ draw.date | safeDrawDate }}</td>
                                <td><app-draw-shift-badge [shift]="draw.shift"></app-draw-shift-badge></td>
                                <td>
                                    <a [routerLink]="['/explorer', draw.number.slice(-2)]">{{ draw.number }}</a>
                                </td>
                                <td>{{ draw.corrido }}</td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>
            }
        </div>
    `,
    styles: [
        `
            .explorer-page {
                padding: 1.5rem;
                max-width: 1200px;
                margin: 0 auto;
                display: flex;
                flex-direction: column;
                gap: 1.25rem;
            }
            .explorer-search {
                display: flex;
                gap: 0.75rem;
                align-items: center;
            }
            .explorer-search p-iconfield {
                flex: 0 1 220px;
            }
            .explorer-header {
                padding: 1.5rem;
            }
            .terminal-identity {
                display: flex;
                gap: 2rem;
                align-items: center;
            }
            .balls-row {
                display: flex;
                gap: 0.5rem;
            }
            .terminal-title-row {
                display: flex;
                align-items: center;
                gap: 1rem;
            }
            .terminal-number {
                font-size: 3rem;
                font-weight: 900;
                color: var(--text-color);
                margin: 0;
            }
            .terminal-meta {
                display: flex;
                gap: 1.5rem;
                margin-top: 0.5rem;
                font-size: 0.875rem;
                color: var(--text-color-secondary);
                flex-wrap: wrap;
            }
            .meta-label {
                color: var(--text-color-secondary);
                font-size: 0.75rem;
                text-transform: uppercase;
            }
            .stat-cards {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
                gap: 1rem;
            }
            .stat-card {
                padding: 1rem;
            }
            .stat-label {
                font-size: 0.75rem;
                color: var(--text-color-secondary);
                text-transform: uppercase;
                font-weight: 600;
                margin-bottom: 0.375rem;
            }
            .stat-value {
                font-size: 1.5rem;
                font-weight: 800;
                color: var(--text-color);
            }
            .stat-value.small {
                font-size: 1rem;
            }
            .stat-value.muted {
                color: var(--text-color-secondary);
            }
            a.stat-value {
                color: var(--primary-color);
                text-decoration: none;
            }
            a.stat-value:hover {
                text-decoration: underline;
            }
            .explorer-tabs {
                padding: 1.25rem;
            }
            .recent-draws-section {
                padding: 1.25rem;
            }
            .section-title {
                font-size: 1.125rem;
                font-weight: 700;
                color: var(--text-color);
                margin-bottom: 0.75rem;
            }
            .explorer-skeletons {
                display: flex;
                flex-direction: column;
                gap: 1rem;
            }
            @media (max-width: 600px) {
                .terminal-identity {
                    flex-direction: column;
                    align-items: flex-start;
                    gap: 1rem;
                }
            }
        `
    ]
})
export class NumberExplorerComponent {
    readonly store = inject(NumberHistoryStore);
    readonly sync = inject(SyncStore);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    searchNumber = '';

    private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
    readonly routeNumber = () => this.params()?.get('number') ?? null;

    get isBadRequest(): boolean {
        const err = this.store.error();
        const status = (err as any)?.status ?? (err as any)?.statusCode;
        return status === 400;
    }

    constructor() {
        // Con número en la ruta se muestra ese; sin número, el de la última tirada.
        this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => this.store.loadHistory(params.get('number')));
    }

    onSearch(): void {
        const num = this.searchNumber.replace(/\D/g, '');
        if (!num) return;
        this.store.loadHistory(num);
        const terminal = num.slice(-2).padStart(2, '0');
        void this.router.navigate(['/explorer', terminal]);
    }

    onLatest(): void {
        this.store.loadHistory(null);
        void this.router.navigate(['/explorer']);
    }

    onCellClick(terminal: string): void {
        void this.router.navigate(['/explorer', terminal]);
    }
}
