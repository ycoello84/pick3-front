import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { DecisionContext, SyncProgress } from '../../../domain/models/sync.model';
import { DrawShiftBadgeComponent } from '../../../shared/ui/draw-shift-badge/draw-shift-badge.component';
import { LotteryBallComponent } from '../../../shared/ui/lottery-ball/lottery-ball.component';
import { SafeDrawDatePipe } from '../../../shared/pipes/format.pipes';
import { shiftLabel, TagSeverity, todayIso } from '../consecutive-lab.utils';

/** Barra de certeza: qué hay realmente en la BD y si se puede decidir con esos datos. */
@Component({
    selector: 'app-sync-freshness-bar',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ButtonModule, ProgressBarModule, SkeletonModule, TagModule, DrawShiftBadgeComponent, LotteryBallComponent, SafeDrawDatePipe],
    template: `
        <div class="card mb-0">
            <div class="flex flex-wrap items-center justify-between gap-6">
                <div class="flex flex-col gap-3 min-w-0">
                    <span class="text-muted-color font-medium">Última secuencia oficial en la base de datos</span>

                    @if (context(); as ctx) {
                        @if (ctx.latest && ctx.penultimate) {
                            <div class="flex flex-wrap items-center gap-3">
                                <div class="flex flex-col items-center gap-1">
                                    <div class="flex gap-1">
                                        @for (d of digits(ctx.penultimate.terminal); track $index) {
                                            <app-lottery-ball [value]="d"></app-lottery-ball>
                                        }
                                    </div>
                                    <span class="text-xs text-muted-color">{{ ctx.penultimate.date | safeDrawDate }} · {{ label(ctx.penultimate.shift) }}</span>
                                </div>
                                <i class="pi pi-arrow-right text-muted-color"></i>
                                <div class="flex flex-col items-center gap-1">
                                    <div class="flex gap-1">
                                        @for (d of digits(ctx.latest.terminal); track $index) {
                                            <app-lottery-ball [value]="d"></app-lottery-ball>
                                        }
                                    </div>
                                    <span class="text-xs text-muted-color">{{ ctx.latest.date | safeDrawDate }} · {{ label(ctx.latest.shift) }}</span>
                                </div>
                                @if (ctx.expectedNext; as next) {
                                    <i class="pi pi-arrow-right text-muted-color"></i>
                                    <div class="flex flex-col items-center gap-1">
                                        <div class="flex items-center justify-center rounded-full border-2 border-dashed border-primary text-primary font-bold" style="width: 44px; height: 44px">?</div>
                                        <span class="text-xs text-muted-color">{{ next.date | safeDrawDate }} · {{ label(next.shift) }}</span>
                                    </div>
                                }
                            </div>
                            @if (ctx.expectedNext; as next) {
                                <span class="text-sm">
                                    Próximo sorteo a decidir:
                                    <strong>{{ next.date | safeDrawDate : 'long' }}</strong>
                                    <app-draw-shift-badge [shift]="next.shift"></app-draw-shift-badge>
                                </span>
                            }
                        } @else {
                            <span class="text-muted-color">Aún no hay dos tiradas registradas. Sincroniza para cargarlas.</span>
                        }
                    } @else if (loading()) {
                        <p-skeleton width="22rem" height="3.5rem"></p-skeleton>
                    } @else if (error()) {
                        <span class="text-red-500 text-sm">{{ error() }}</span>
                    }
                </div>

                <div class="flex flex-col items-start lg:items-end gap-3">
                    @if (status(); as s) {
                        <p-tag [severity]="s.severity" [icon]="s.icon" [value]="s.label"></p-tag>
                    }
                    <div class="flex items-center gap-2">
                        @if (error()) {
                            <p-button label="Reintentar" icon="pi pi-replay" severity="secondary" size="small" [outlined]="true" (onClick)="retry.emit()"></p-button>
                        }
                        <p-button
                            [label]="busy() ? 'Sincronizando… ' + elapsed() : 'Sincronizar sorteos'"
                            [icon]="busy() ? 'pi pi-sync pi-spin' : 'pi pi-sync'"
                            [disabled]="busy() || serverBusy()"
                            size="small"
                            (onClick)="syncRequested.emit()"
                        ></p-button>
                    </div>
                </div>
            </div>

            @if (busy()) {
                <div class="mt-4">
                    <p-progressbar [mode]="progress() ? 'determinate' : 'indeterminate'" [value]="progress()?.percentage ?? 0" [showValue]="false" [style]="{ height: '0.5rem' }"></p-progressbar>
                    <small class="text-muted-color">{{ progress()?.message || 'Consultando la fuente oficial…' }}</small>
                </div>
            }
        </div>
    `
})
export class SyncFreshnessBarComponent {
    readonly context = input<DecisionContext | null>(null);
    readonly loading = input(false);
    readonly error = input<string | null>(null);
    readonly busy = input(false);
    /** Otra pestaña o usuario está sincronizando en el servidor. */
    readonly serverBusy = input(false);
    readonly progress = input<SyncProgress | null>(null);
    readonly elapsed = input('0:00');

    readonly syncRequested = output<void>();
    readonly retry = output<void>();

    readonly label = shiftLabel;

    /** Veredicto de integridad: ¿se puede decidir con lo que hay en la BD? */
    readonly status = computed<{ severity: TagSeverity; icon: string; label: string } | null>(() => {
        if (this.busy()) return { severity: 'info', icon: 'pi pi-sync', label: 'Sincronizando…' };
        if (this.serverBusy()) return { severity: 'info', icon: 'pi pi-clock', label: 'Hay otra sincronización en curso' };
        const ctx = this.context();
        if (!ctx?.latest || !ctx.penultimate) return null;
        if (!ctx.areStrictlyConsecutive) {
            return { severity: 'warn', icon: 'pi pi-exclamation-triangle', label: 'Salto detectado entre sorteos — sincroniza antes de decidir' };
        }
        // Si el próximo sorteo esperado ya quedó en el pasado, faltan sorteos por descargar.
        if (ctx.expectedNext && ctx.expectedNext.date < todayIso()) {
            return { severity: 'warn', icon: 'pi pi-exclamation-triangle', label: 'Pueden faltar sorteos recientes — sincroniza' };
        }
        return { severity: 'success', icon: 'pi pi-check-circle', label: 'Secuencia continua verificada' };
    });

    digits(terminal: string): string[] {
        return terminal.split('');
    }
}
