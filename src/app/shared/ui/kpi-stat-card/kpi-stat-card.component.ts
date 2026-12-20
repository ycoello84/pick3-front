import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-kpi-stat-card',
    standalone: true,
    imports: [CommonModule],
    template: `
        <div class="kpi-stat-card">
            <div class="kpi-icon" [class]="'kpi-icon-' + iconClass">
                <i class="pi" [class]="icon"></i>
            </div>
            <div class="kpi-content">
                <div class="kpi-label">{{ label }}</div>
                <div class="kpi-value">{{ value }}</div>
                <div class="kpi-subtext" *ngIf="subtext">{{ subtext }}</div>
            </div>
        </div>
    `,
    styles: [`
        .kpi-stat-card {
            display: flex;
            align-items: center;
            gap: 1rem;
            padding: 1.25rem;
            border-radius: 0.75rem;
            background: var(--surface-card);
            border: 1px solid var(--surface-border);
            box-shadow: 0 2px 4px -1px rgba(0,0,0,0.05);
        }
        .kpi-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 48px;
            height: 48px;
            border-radius: 0.5rem;
            background: var(--primary-color);
            color: #ffffff;
            font-size: 1.5rem;
        }
        .kpi-icon-kpi { background: #0d6efd; }
        .kpi-icon-fire { background: #dc3545; }
        .kpi-icon-snowflake { background: #0dcaf0; color: #212529; }
        .kpi-icon-dice { background: #6f42c1; }
        .kpi-content { display: flex; flex-direction: column; }
        .kpi-label { font-size: 0.875rem; color: var(--text-color-secondary); font-weight: 500; }
        .kpi-value { font-size: 1.75rem; font-weight: 800; color: var(--text-color); line-height: 1.2; }
        .kpi-subtext { font-size: 0.75rem; color: var(--text-color-secondary); margin-top: 0.25rem; }
    `]
})
export class KpiStatCardComponent {
    @Input({ required: true }) label!: string;
    @Input({ required: true }) value!: string | number;
    @Input() subtext?: string;
    @Input() icon = 'pi-chart-bar';
    @Input() iconClass = 'kpi';
}
