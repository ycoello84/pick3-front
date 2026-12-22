import { SafeDrawDatePipe } from './format.pipes';

describe('SafeDrawDatePipe', () => {
    const pipe = new SafeDrawDatePipe();

    it('muestra 2026-09-24 como día 24 (fecha local, no medianoche UTC)', () => {
        const result = pipe.transform('2026-09-24');

        expect(result).toContain('2026');
        expect(result).toContain('24');
    });

    it('formato corto usa día/mes/año', () => {
        const result = pipe.transform('2026-09-24', 'short');

        expect(result).toBe('24/09/2026');
    });

    it('formato largo incluye día de la semana', () => {
        const result = pipe.transform('2026-09-24', 'long');

        // 24 de septiembre de 2026 es jueves.
        expect(result.toLowerCase()).toContain('jue');
    });

    it('devuelve cadena vacía para null/undefined', () => {
        expect(pipe.transform(null)).toBe('');
        expect(pipe.transform(undefined)).toBe('');
    });

    it('devuelve el valor original si no es una fecha', () => {
        expect(pipe.transform('no-es-fecha')).toBe('no-es-fecha');
    });
});
