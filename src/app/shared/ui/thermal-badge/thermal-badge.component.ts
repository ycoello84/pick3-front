import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

type Severity = 'HOT' | 'WARM' | 'COLD';

@Component({
    selector: 'app-thermal-badge',
    standalone: true,
    imports: [CommonModule],
    template: `<span class="thermal-badge" [class]="'thermal-' + status">
        <i class="pi" [class]="icon"></i>
        {{ status }}
    </span>`,
    styles: [`
        .thermal-badge {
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
        .thermal-HOT { background: #f8d7da; color: #721c24; }
        .thermal-WARM { background: #fff3cd; color: #856404; }
        .thermal-COLD { background: #d1ecf1; color: #0c5460; }
        .pi-bolt { font-size: 0.875rem; }
        .pi-sun { font-size: 0.875rem; }
        .pi-snowflake { font-size: 0.875rem; }
    `]
})
export class ThermalBadgeComponent {
    @Input({ required: true }) status!: Severity;

    get icon(): string {
        switch (this.status) {
            case 'HOT': return 'pi-bolt';
            case 'WARM': return 'pi-sun';
            case 'COLD': return 'pi-snowflake';
            default: return 'pi-circle';
        }
    }
}
