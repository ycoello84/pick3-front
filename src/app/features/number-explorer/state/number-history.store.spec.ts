import { fakeAsync, flush, TestBed, tick } from '@angular/core/testing';
import { NumberHistoryStore } from './number-history.store';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { NumberHistoryProfile } from '../../../domain/models/number-history.model';
import { DrawsSnapshot } from '../../../domain/models/latest-draws.model';
import { SyncStore } from '../../../core/state/sync.store';

const profile: NumberHistoryProfile = {
    queriedInput: '63',
    terminal: '63',
    decena: 6,
    unidad: 3,
    totalOccurrences: 5,
    lastSeenIsoDate: '2026-09-24',
    lastFollowingTerminal: '71',
    lastPrecedingTerminal: '00',
    nextTransitions: {
        totalTransitions: 4,
        mostFrequentNumber: { terminal: '71', count: 2, percentage: 50 },
        mostFrequentDecena: null,
        mostFrequentUnidad: null,
        topNumbers: [],
        topDecenas: [],
        topUnidades: [],
        allCounts: {}
    },
    previousTransitions: {
        totalTransitions: 0,
        mostFrequentNumber: null,
        mostFrequentDecena: null,
        mostFrequentUnidad: null,
        topNumbers: [],
        topDecenas: [],
        topUnidades: [],
        allCounts: {}
    },
    recentDraws: []
};

class FakeRepository {
    latestTerminal: string | null = '52';
    historyCalls: string[] = [];
    emptyDb = false;
    snapshotCalls = 0;

    async getDrawsSnapshot(_days?: number): Promise<DrawsSnapshot> {
        this.snapshotCalls++;
        return { ids: [], latest: this.latestTerminal ? { id: 1, date: '', shift: 'DIA', number: '520', terminal: this.latestTerminal } : null };
    }

    async getNumberHistory(number: string): Promise<NumberHistoryProfile> {
        this.historyCalls.push(number);
        if (this.emptyDb) return null as any;
        return profile;
    }

    getRecentDaysSummary = (() => Promise.reject(new Error('no usado'))) as any;
    syncFromApi = (() => Promise.reject(new Error('no usado'))) as any;
    getConsecutiveAnalysis = (() => Promise.reject(new Error('no usado'))) as any;
    getDaySummary = (() => Promise.reject(new Error('no usado'))) as any;
    getDateSummary = (() => Promise.reject(new Error('no usado'))) as any;
    recordDraw = (() => Promise.reject(new Error('no usado'))) as any;
}

function setup() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        providers: [NumberHistoryStore, { provide: Pick3AnalyticsRepository, useClass: FakeRepository }]
    });
    const store = TestBed.inject(NumberHistoryStore);
    const repo = TestBed.inject(Pick3AnalyticsRepository) as unknown as FakeRepository;
    return { store, repo };
}

describe('NumberHistoryStore', () => {
    it('sin número en la ruta carga el historial del último número', fakeAsync(() => {
        const { store, repo } = setup();

        store.loadHistory(null);
        flush();
        tick();

        expect(repo.snapshotCalls).toBe(1);
        expect(repo.historyCalls).toEqual(['52']);
        expect(store.data()?.terminal).toBe('63');
        expect(store.isLatest()).toBeTrue();
    }));

    it('con número en la ruta consulta directamente ese número', fakeAsync(() => {
        const { store, repo } = setup();

        store.loadHistory('63');
        flush();
        tick();

        expect(repo.historyCalls).toEqual(['63']);
        expect(repo.snapshotCalls).toBe(0);
        expect(store.isLatest()).toBeFalse();
    }));

    it('base de datos vacía: el loader devuelve null y no lanza', fakeAsync(() => {
        const { store, repo } = setup();
        repo.emptyDb = true;

        store.loadHistory('63');
        flush();
        tick();

        expect(store.data()).toBeNull();
        expect(store.error()).toBeFalsy();
    }));

    it('sin último número guardado devuelve null sin consultar historial', fakeAsync(() => {
        const { store, repo } = setup();
        repo.latestTerminal = null;

        store.loadHistory();
        flush();
        tick();

        expect(repo.historyCalls).toEqual([]);
        expect(store.data()).toBeNull();
    }));

    it('recarga cuando cambia dataVersion (fin de sincronización)', fakeAsync(() => {
        const { store, repo } = setup();

        store.loadHistory('63');
        flush();
        tick();
        expect(repo.historyCalls).toEqual(['63']);

        TestBed.inject(SyncStore).dataVersion.update((v) => v + 1);
        flush();
        tick();

        expect(repo.historyCalls).toEqual(['63', '63']);
    }));

    it('ignora entradas vacías o con espacios', fakeAsync(() => {
        const { store, repo } = setup();

        store.loadHistory('  ');
        flush();
        tick();

        expect(store.isLatest()).toBeTrue();
        expect(repo.historyCalls).toEqual(['52']);
    }));
});
