import { Output, EventEmitter, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-empty-or-error-state',
    standalone: true,
    imports: [CommonModule],
    template: `
        <div class="empty-or-error-state">
            <div class="empty-icon">
                <i class="pi" [class]="icon"></i>
            </div>
            <h3 class="empty-title">{{ title }}</h3>
            <p class="empty-message">{{ message }}</p>
            <button *ngIf="actionLabel" class="empty-action" (click)="onAction.emit()">{{ actionLabel }}</button>
        </div>
    `,
    styles: [`
        .empty-or-error-state {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            height: 100%;
            padding: 3rem;
            text-align: center;
        }
        .empty-icon { font-size: 3rem; color: var(--text-color-subdued); margin-bottom: 1rem; }
        .empty-title { font-size: 1.5rem; font-weight: 700; color: var(--text-color); margin: 0 0 0.5rem 0; }
        .empty-message { font-size: 1rem; color: var(--text-color-secondary); margin: 0 0 2rem 0; }
        .empty-action {
            padding: 0.625rem 1.5rem;
            background: var(--primary-color);
            color: #ffffff;
            border: none;
            border-radius: 0.375rem;
            font-weight: 600;
            cursor: pointer;
        }
        .empty-action:hover { opacity: 0.9; }
    `]
})
export class EmptyOrErrorStateComponent {
    @Input() icon = 'pi-inbox';
    @Input() title = 'No data available';
    @Input() message = 'There is no data to display at the moment.';
    @Input() actionLabel?: string;
    @Output() onAction = new EventEmitter<void>();
}
