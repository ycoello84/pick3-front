import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ProgressSpinnerModule } from 'primeng/progressspinner';

/**
 * Indicador de carga reutilizable. Muestra un spinner de PrimeNG centrado
 * con un mensaje opcional, para que el usuario vea que algo está pasando
 * mientras carga la página o un recurso.
 */
@Component({
    selector: 'app-loading-spinner',
    standalone: true,
    imports: [CommonModule, ProgressSpinnerModule],
    template: `
        <div class="loading-container" *ngIf="visible" [class.inline]="inline">
            <p-progressSpinner [style]="{ width: size + 'px', height: size + 'px' }" strokeWidth="4" animationDuration=".8s" ariaLabel="Cargando"></p-progressSpinner>
            <p class="loading-message" *ngIf="message">{{ message }}</p>
        </div>
    `,
    styles: [
        `
            .loading-container {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 0.75rem;
                padding: 3rem 1rem;
                width: 100%;
            }
            .loading-container.inline {
                padding: 1.5rem 1rem;
            }
            .loading-message {
                margin: 0;
                font-size: 0.875rem;
                color: var(--text-color-subdued);
            }
        `
    ]
})
export class LoadingSpinnerComponent {
    @Input({ required: true }) visible = false;
    @Input() message = 'Cargando datos...';
    @Input() size = 48;
    @Input() inline = false;
}
