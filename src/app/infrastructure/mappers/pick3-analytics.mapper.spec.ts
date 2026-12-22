import { Pick3AnalyticsMapper } from './pick3-analytics.mapper';
import { NumberHistoryResponseDto } from '../dto/recent-days-response.dto';

/** JSON tal como lo envía el backend en GET /pick3/history/63. */
const history63: NumberHistoryResponseDto = {
    queriedInput: '63',
    number: '63',
    decena: 6,
    unidad: 3,
    totalOccurrences: 5,
    lastDate: '2026-09-25T02:35:00.000Z',
    lastNumber: 71,
    beforeNumber: 100,
    nextSummary: {
        totalTransitions: 4,
        mostFrequentNumber: { value: '71', count: 2, percentage: 50 },
        mostFrequentDecena: { value: '7', count: 2, percentage: 50 },
        mostFrequentUnidad: { value: '1', count: 2, percentage: 50 },
        topNumbers: [
            { value: '71', count: 2, percentage: 50 },
            { value: '05', count: 1, percentage: 25 },
            { value: '42', count: 1, percentage: 25 }
        ],
        topDecenas: [
            { value: '7', count: 2, percentage: 50 },
            { value: '0', count: 1, percentage: 25 }
        ],
        topUnidades: [
            { value: '1', count: 2, percentage: 50 },
            { value: '2', count: 1, percentage: 25 }
        ],
        allCounts: { '71': 2, '05': 1, '42': 1 }
    },
    beforeSummary: {
        totalTransitions: 3,
        mostFrequentNumber: null,
        mostFrequentDecena: null,
        mostFrequentUnidad: null,
        topNumbers: [{ value: '00', count: 3, percentage: 100 }],
        topDecenas: [],
        topUnidades: [],
        allCounts: { '00': 3 }
    },
    recentDraws: [
        { id: 10, fecha: '2026-09-24', dia: '01', draw: 'Noche', fijo: '663', centena: 6, decena: 6, unidad: 3, corrido: '123' },
        { id: 9, fecha: '2026-09-23', dia: '01', draw: 'Dia', fijo: '063', centena: 0, decena: 6, unidad: 3, corrido: '456' }
    ]
};

describe('Pick3AnalyticsMapper.toNumberHistoryDomain', () => {
    it('mapea el JSON real de history/63', () => {
        const domain = Pick3AnalyticsMapper.toNumberHistoryDomain(history63);

        expect(domain.terminal).toBe('63');
        expect(domain.totalOccurrences).toBe(5);
        // P3: la fecha visible sale de recentDraws[0].fecha, no del timestamp lastDate.
        expect(domain.lastSeenIsoDate).toBe('2026-09-24');
    });

    it('convierte value a terminal y Dia/Noche a DIA/NOCHE', () => {
        const domain = Pick3AnalyticsMapper.toNumberHistoryDomain(history63);

        expect(domain.nextTransitions.mostFrequentNumber).toEqual({ terminal: '71', count: 2, percentage: 50 });
        expect(domain.nextTransitions.topNumbers.length).toBe(3);
        expect(domain.nextTransitions.topDecenas[0].terminal).toBe('7');
        expect(domain.recentDraws[0]).toEqual({
            id: 10,
            date: '2026-09-24',
            shift: 'NOCHE',
            number: '663',
            centena: 6,
            decena: 6,
            unidad: 3,
            corrido: '123'
        });
        expect(domain.recentDraws[1].shift).toBe('DIA');
    });

    it('acepta mostFrequent* en null y turnos con acento', () => {
        const dto = {
            ...history63,
            beforeSummary: {
                ...history63.beforeSummary,
                mostFrequentNumber: null,
                mostFrequentDecena: null,
                mostFrequentUnidad: null
            },
            recentDraws: [{ ...history63.recentDraws[0], draw: 'Día' }]
        };
        const domain = Pick3AnalyticsMapper.toNumberHistoryDomain(dto);

        expect(domain.previousTransitions.mostFrequentNumber).toBeNull();
        expect(domain.previousTransitions.mostFrequentDecena).toBeNull();
        expect(domain.recentDraws[0].shift).toBe('DIA');
    });

    it('normaliza beforeNumber 100 a 00 y lastNumber a 71', () => {
        const domain = Pick3AnalyticsMapper.toNumberHistoryDomain(history63);

        expect(domain.lastPrecedingTerminal).toBe('00');
        expect(domain.lastFollowingTerminal).toBe('71');
    });

    it('normaliza beforeNumber 0 a 00', () => {
        const dto = { ...history63, beforeNumber: 0 };
        const domain = Pick3AnalyticsMapper.toNumberHistoryDomain(dto);

        expect(domain.lastPrecedingTerminal).toBe('00');
    });

    it('usa lastDate como respaldo cuando no hay recentDraws', () => {
        const dto = { ...history63, recentDraws: [], lastDate: '2026-09-25T02:35:00.000Z' };
        const domain = Pick3AnalyticsMapper.toNumberHistoryDomain(dto);

        // Timestamp UTC: la fecha local puede variar; solo se comprueba que no queda null.
        expect(domain.recentDraws).toEqual([]);
        expect(domain.lastSeenIsoDate).not.toBeNull();
    });
});

describe('Pick3AnalyticsMapper.toDrawsSnapshot', () => {
    it('extrae ids de dailyBreakdown y la última tirada de recentDraws', () => {
        const dto = {
            dailyBreakdown: [
                {
                    date: '2026-09-24',
                    draws: [
                        { id: 1, draw: 'Dia', fijo: '111' },
                        { id: 2, draw: 'Noche', fijo: '520', number2Digits: '20' }
                    ]
                },
                { date: '2026-09-25', draws: [{ id: 3, draw: 'Dia', fijo: '333' }] }
            ],
            recentDraws: [{ id: 5, fecha: '2026-09-26', draw: 'Noche', fijo: '410' }]
        };
        const snapshot = Pick3AnalyticsMapper.toDrawsSnapshot(dto);

        expect(snapshot.ids.sort()).toEqual([1, 2, 3, 5]);
        expect(snapshot.latest).toEqual({
            id: 5,
            date: '2026-09-26',
            shift: 'NOCHE',
            number: '410',
            terminal: '10'
        });
    });

    it('devuelve latest null con la base vacía', () => {
        const snapshot = Pick3AnalyticsMapper.toDrawsSnapshot({ dailyBreakdown: [] });

        expect(snapshot.ids).toEqual([]);
        expect(snapshot.latest).toBeNull();
    });
});
