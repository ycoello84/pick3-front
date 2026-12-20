import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

type Shift = 'DIA' | 'NOCHE';

@Component({
    selector: 'app-draw-shift-badge',
    standalone: true,
    imports: [CommonModule],
    template: `<span class="draw-shift-badge" [class]="'shift-' + shift">
        <i class="pi" [class]="icon"></i>
        {{ label }}
    </span>`,
    styles: [`
        .draw-shift-badge {
            display: inline-flex;
            align-items: center;
            gap: 0.5rem;
            padding: 0.25rem 0.75rem;
            border-radius: 1rem;
            font-size: 0.75rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .shift-DIA { background: #fef3c7; color: #92400e; }
        .shift-NOCHE { background: #e0e7ff; color: #312e81; }
        .pi-sun { font-size: 0.875rem; }
        .pi-moon { font-size: 0.875rem; }
    `]
})
export class DrawShiftBadgeComponent {
    @Input({ required: true }) shift!: Shift;

    get icon(): string {
        return this.shift === 'DIA' ? 'pi-sun' : 'pi-moon';
    }

    get label(): string {
        return this.shift === 'DIA' ? 'Día' : 'Noche';
    }
}
