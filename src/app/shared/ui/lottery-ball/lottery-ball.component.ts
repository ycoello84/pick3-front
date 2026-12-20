import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-lottery-ball',
    standalone: true,
    imports: [CommonModule],
    template: `<div class="lottery-ball" [class]="'ball-' + value">
        <span>{{ value }}</span>
    </div>`,
    styles: [`
        .lottery-ball {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 44px;
            height: 44px;
            border-radius: 50%;
            font-weight: 700;
            font-size: 1.125rem;
            color: #ffffff;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            user-select: none;
        }
        .ball-0 { background: #0d6efd; }
        .ball-1 { background: #6610f2; }
        .ball-2 { background: #6f42c1; }
        .ball-3 { background: #d63384; }
        .ball-4 { background: #dc3545; }
        .ball-5 { background: #fd7e14; }
        .ball-6 { background: #ffc107; color: #212529; }
        .ball-7 { background: #20c997; color: #212529; }
        .ball-8 { background: #0dcaf0; color: #212529; }
        .ball-9 { background: #6c757d; }
    `]
})
export class LotteryBallComponent {
    @Input({ required: true }) value!: string | number;
}
