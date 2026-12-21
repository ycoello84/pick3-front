import { Component, inject, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputOtpModule } from 'primeng/inputotp';
import { SelectButtonModule } from 'primeng/selectbutton';
import { DatePickerModule } from 'primeng/datepicker';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageService } from 'primeng/api';
import { ConfirmationService } from 'primeng/api';
import { SkeletonModule } from 'primeng/skeleton';
import { DrawsOperationsStore } from './state/draws-operations.store';
import { PadTwoDigitsPipe } from '../../shared/pipes/format.pipes';
import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner/loading-spinner.component';

@Component({
    selector: 'app-draws-operations',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterModule,
        InputTextModule,
        InputNumberModule,
        InputOtpModule,
        SelectButtonModule,
        DatePickerModule,
        ButtonModule,
        ToastModule,
        ConfirmDialogModule,
        SkeletonModule,
        LoadingSpinnerComponent,
        PadTwoDigitsPipe
    ],
    providers: [MessageService, ConfirmationService],
    template: `
        <p-toast></p-toast>
        <p-confirmDialog></p-confirmDialog>

        <div class="operations-page">
            <div class="operations-section">
                <h2 class="section-title">Registro Manual de Sorteo</h2>
                <form class="draw-form" (ngSubmit)="onSubmit()">
                    <div class="form-row">
                        <div class="form-group">
                            <label class="form-label">Fecha del Sorteo</label>
                            <p-datepicker
                                [(ngModel)]="drawDate"
                                name="drawDate"
                                inputId="drawDate"
                                dateFormat="yy-mm-dd"
                                [showIcon]="true"
                                touchUI="true"
                                required
                            ></p-datepicker>
                        </div>
                        <div class="form-group">
                            <label class="form-label">Tipo de Turno</label>
                            <p-selectbutton
                                [(ngModel)]="drawType"
                                name="drawType"
                                [options]="drawTypeOptions"
                                optionLabel="label"
                                optionValue="value"
                                required
                            ></p-selectbutton>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label class="form-label">Número (3 dígitos)</label>
                            <p-inputOtp
                                [(ngModel)]="drawNumber"
                                name="drawNumber"
                                inputId="drawNumber"
                                [length]="3"
                                [mask]="true"
                                showMask="true"
                                placeholder="000"
                                required
                            ></p-inputOtp>
                        </div>
                        <div class="form-group">
                            <label class="form-label">Fireball (opcional)</label>
                            <p-inputnumber
                                [(ngModel)]="drawFireball"
                                name="drawFireball"
                                inputId="drawFireball"
                                [min]="0"
                                [max]="9"
                                placeholder="0-9"
                            ></p-inputnumber>
                        </div>
                    </div>
                    <div class="form-actions">
                        <button
                            type="submit"
                            class="btn-submit"
                            [disabled]="store.recording()"
                            [class.submitting]="store.recording()"
                        >
                            {{ store.recording() ? 'Registrando...' : 'Registrar Sorteo' }}
                        </button>
                    </div>
                </form>
                <div class="form-message" *ngIf="store.error()" class="error-message">
                    {{ store.error() }}
                </div>
                <div class="last-draw" *ngIf="store.lastDraw()">
                    <div class="success-chip">
                        Sorteo registrado: <strong>{{ store.lastDraw()!.number | padTwoDigits }}</strong>
                        ({{
                            store.lastDraw()!.drawType === 'MIDDAY' ? 'Día' : 'Noche'
                        }}) - {{ store.lastDraw()!.drawDate | slice:0:10 }}
                    </div>
                </div>
            </div>

            <div class="operations-section">
                <h2 class="section-title">Sincronización Externa</h2>
                <div class="sync-panel">
                    <button
                        class="btn-sync"
                        [disabled]="store.syncing()"
                        (click)="onSync()"
                    >
                        {{ store.syncing() ? 'Sincronizando...' : 'Sincronizar desde API Externa' }}
                    </button>
                    <div class="sync-message" *ngIf="store.syncMessage()">
                        {{ store.syncMessage() }}
                    </div>
                    <app-loading-spinner
                        *ngIf="store.syncing()"
                        [visible]="store.syncing()"
                        [inline]="true"
                        message="Enviando solicitud de sincronización..."
                    ></app-loading-spinner>
                    <p class="sync-hint">
                        El proceso se ejecuta de forma asíncrona en segundo plano.
                        Puede tardar varios minutos dependiendo del volumen de datos.
                    </p>
                </div>
            </div>
        </div>
    `,
    styles: [`
        .operations-page { padding: 1.5rem; max-width: 800px; margin: 0 auto; }
        .operations-section { margin-bottom: 2rem; }
        .section-title { font-size: 1.25rem; font-weight: 700; color: var(--text-color); margin-bottom: 1rem; }
        .draw-form { display: flex; flex-direction: column; gap: 1rem; padding: 1.5rem; border-radius: 0.75rem; background: var(--surface-card); border: 1px solid var(--surface-border); }
        .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
        .form-group { display: flex; flex-direction: column; gap: 0.375rem; }
        .form-label { font-size: 0.75rem; color: var(--text-color-subdued); font-weight: 600; text-transform: uppercase; }
        .form-actions { display: flex; justify-content: flex-end; margin-top: 0.5rem; }
        .btn-submit { padding: 0.625rem 1.5rem; background: var(--primary-color); color: #ffffff; border: none; border-radius: 0.5rem; font-weight: 600; cursor: pointer; }
        .btn-submit:hover:not([disabled]) { opacity: 0.9; }
        .btn-submit:disabled { opacity: 0.6; cursor: not-allowed; }
        .btn-submit.submitting { opacity: 0.8; }
        .form-message { margin-top: 0.5rem; }
        .error-message { color: #dc3545; font-size: 0.875rem; background: #f8d7da; padding: 0.75rem; border-radius: 0.5rem; border: 1px solid #f5c6cb; }
        .success-chip { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.625rem 1rem; background: #d1ecf1; color: #0c5460; border-radius: 0.5rem; font-size: 0.875rem; border: 1px solid #bee5eb; }
        .sync-panel { padding: 1.5rem; border-radius: 0.75rem; background: var(--surface-card); border: 1px solid var(--surface-border); display: flex; flex-direction: column; gap: 1rem; }
        .btn-sync { padding: 0.625rem 1.5rem; background: #6c757d; color: #ffffff; border: none; border-radius: 0.5rem; font-weight: 600; cursor: pointer; }
        .btn-sync:hover:not([disabled]) { opacity: 0.9; }
        .btn-sync:disabled { opacity: 0.6; cursor: not-allowed; }
        .sync-message { padding: 0.75rem; background: #fff3cd; color: #856404; border-radius: 0.5rem; border: 1px solid #ffeeba; font-size: 0.875rem; }
        .sync-hint { font-size: 0.75rem; color: var(--text-color-subdued); font-style: italic; margin-top: 0.5rem; }
    `]
})
export class DrawsOperationsComponent {
    readonly store = inject(DrawsOperationsStore);
    readonly messageService = inject(MessageService);
    readonly confirmationService = inject(ConfirmationService);

    readonly recording = computed(() => this.store.recording());
    readonly syncing = computed(() => this.store.syncing());

    drawDate = new Date().toISOString().slice(0, 10);
    drawType = 'MIDDAY' as const;
    drawNumber = '';
    drawFireball: number | null = null;

    readonly drawTypeOptions = [
        { label: 'Día (MIDDAY)', value: 'MIDDAY' as const },
        { label: 'Noche (EVENING)', value: 'EVENING' as const }
    ];

    constructor() {
        effect(() => {
            if (this.store.lastDraw()) {
                this.messageService.add({
                    severity: 'success',
                    summary: 'Sorteo registrado',
                    detail: `Número ${this.store.lastDraw()!.number} registrado correctamente`
                });
            }
        });
    }

    async onSubmit(): Promise<void> {
        if (!this.drawNumber || this.drawNumber.length !== 3) {
            this.messageService.add({ severity: 'warn', summary: 'Validación', detail: 'El número debe tener 3 dígitos' });
            return;
        }

        const request = {
            drawDate: this.drawDate,
            drawType: this.drawType,
            number: this.drawNumber,
            fireball: this.drawFireball ?? undefined
        };

        const result = await this.store.recordDraw(request);
        if (result) {
            this.drawNumber = '';
            this.drawFireball = null;
        }
    }

    async onSync(): Promise<void> {
        this.confirmationService.confirm({
            header: 'Confirmar sincronización',
            message: 'La sincronización se ejecuta de forma asíncrona en segundo plano. ¿Desea continuar?',
            accept: async () => {
                const result = await this.store.syncFromApi();
                if (result) {
                    this.messageService.add({
                        severity: 'info',
                        summary: 'Sincronización iniciada',
                        detail: result
                    });
                }
            }
        });
    }
}
