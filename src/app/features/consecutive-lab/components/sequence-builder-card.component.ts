import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TooltipModule } from 'primeng/tooltip';
import { TargetDraw } from '../../../domain/models/consecutive-analysis.model';
import { LotteryBallComponent } from '../../../shared/ui/lottery-ball/lottery-ball.component';

interface TargetOption {
    label: string;
    value: TargetDraw;
    icon: string;
}

/** Constructor de la secuencia: [D1] → [D2] → [? turno de D3]. */
@Component({
    selector: 'app-sequence-builder-card',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, SelectButtonModule, TooltipModule, LotteryBallComponent],
    template: `
        <div class="card mb-0">
            <div class="flex flex-wrap items-end gap-6">
                <div class="flex flex-col gap-2">
                    <label class="text-sm font-medium text-muted-color" for="seq-first">Primer sorteo (D1)</label>
                    <div class="flex items-center gap-3">
                        <input
                            id="seq-first"
                            class="seq-input"
                            type="text"
                            inputmode="numeric"
                            maxlength="2"
                            placeholder="00"
                            autocomplete="off"
                            [value]="first()"
                            (input)="onInput($event, first)"
                        />
                        <div class="flex gap-1" aria-hidden="true">
                            @for (d of digits(first()); track $index) {
                                <app-lottery-ball [value]="d"></app-lottery-ball>
                            }
                        </div>
                    </div>
                </div>

                <i class="pi pi-arrow-right text-muted-color text-xl pb-3"></i>

                <div class="flex flex-col gap-2">
                    <label class="text-sm font-medium text-muted-color" for="seq-second">Segundo sorteo (D2)</label>
                    <div class="flex items-center gap-3">
                        <input
                            id="seq-second"
                            class="seq-input"
                            type="text"
                            inputmode="numeric"
                            maxlength="2"
                            placeholder="00"
                            autocomplete="off"
                            [value]="second()"
                            (input)="onInput($event, second)"
                        />
                        <div class="flex gap-1" aria-hidden="true">
                            @for (d of digits(second()); track $index) {
                                <app-lottery-ball [value]="d"></app-lottery-ball>
                            }
                        </div>
                    </div>
                </div>

                <i class="pi pi-arrow-right text-muted-color text-xl pb-3"></i>

                <div class="flex flex-col gap-2">
                    <span class="text-sm font-medium text-muted-color">Turno del tercer sorteo (D3)</span>
                    <p-selectbutton [options]="targetOptions" [ngModel]="targetDraw()" (ngModelChange)="onTarget($event)" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabelledBy="Turno del tercer sorteo">
                        <ng-template #item let-option>
                            <i [class]="option.icon"></i>
                            <span class="ml-2">{{ option.label }}</span>
                        </ng-template>
                    </p-selectbutton>
                </div>

                <div class="flex flex-wrap items-center gap-2 ml-auto">
                    <p-button
                        label="Usar secuencia actual"
                        icon="pi pi-bolt"
                        size="small"
                        [disabled]="!canUseCurrent() || disabled()"
                        [outlined]="isCurrent()"
                        pTooltip="Rellena D1, D2 y el turno con las dos últimas tiradas reales"
                        (onClick)="useCurrent.emit()"
                    ></p-button>
                    <p-button label="Invertir" icon="pi pi-arrow-right-arrow-left" severity="secondary" size="small" [outlined]="true" [disabled]="!first() && !second()" (onClick)="swap.emit()"></p-button>
                </div>
            </div>
            @if (isCurrent()) {
                <small class="block mt-3 text-primary"><i class="pi pi-check-circle mr-1"></i>Es la secuencia que está en juego ahora mismo.</small>
            }
        </div>
    `,
    styles: [
        `
            .seq-input {
                width: 4.5rem;
                padding: 0.5rem;
                font-size: 1.5rem;
                font-weight: 700;
                text-align: center;
                border-radius: var(--content-border-radius, 0.5rem);
                border: 1px solid var(--surface-border);
                background: var(--surface-ground);
                color: var(--text-color);
            }
            .seq-input:focus {
                outline: 2px solid var(--primary-color);
                outline-offset: 1px;
            }
        `
    ]
})
export class SequenceBuilderCardComponent {
    readonly first = model('');
    readonly second = model('');
    readonly targetDraw = model<TargetDraw>('all');

    readonly canUseCurrent = input(false);
    readonly isCurrent = input(false);
    readonly disabled = input(false);

    readonly useCurrent = output<void>();
    readonly swap = output<void>();

    readonly targetOptions: TargetOption[] = [
        { label: 'Todos', value: 'all', icon: 'pi pi-clock' },
        { label: 'Día', value: 'dia', icon: 'pi pi-sun' },
        { label: 'Noche', value: 'noche', icon: 'pi pi-moon' }
    ];

    digits(value: string): string[] {
        return value.split('');
    }

    onInput(event: Event, target: { set(value: string): void }): void {
        const el = event.target as HTMLInputElement;
        const clean = el.value.replace(/\D/g, '').slice(0, 2);
        if (el.value !== clean) el.value = clean;
        target.set(clean);
    }

    onTarget(value: TargetDraw | null): void {
        if (value) this.targetDraw.set(value);
    }
}
