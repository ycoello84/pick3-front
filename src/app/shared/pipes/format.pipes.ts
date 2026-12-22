import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'padTwoDigits', standalone: true })
export class PadTwoDigitsPipe implements PipeTransform {
    transform(value: number | string | null | undefined): string {
        if (value === null || value === undefined) return '';
        return String(value).padStart(2, '0');
    }
}

@Pipe({ name: 'safeDrawDate', standalone: true })
export class SafeDrawDatePipe implements PipeTransform {
    transform(value: string | null | undefined, format: 'short' | 'long' = 'short'): string {
        if (!value) return '';
        try {
            // 'YYYY-MM-DD' sin hora es medianoche UTC: se construye la fecha local para
            // no mostrar el dia anterior en zonas UTC-negativas.
            const plain = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            const d = plain
                ? new Date(Number(plain[1]), Number(plain[2]) - 1, Number(plain[3]))
                : new Date(value);
            if (isNaN(d.getTime())) return String(value);
            if (format === 'long') {
                return d.toLocaleDateString('es-ES', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
            }
            return d.toLocaleDateString('es-ES', { year: 'numeric', month: '2-digit', day: '2-digit' });
        } catch {
            return String(value);
        }
    }
}
