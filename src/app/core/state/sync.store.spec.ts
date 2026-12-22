import { TestBed } from '@angular/core/testing';
import { ComponentFixture, fakeAsync, TestBed as TB, tick, flushMicrotasks } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { SyncStore } from './sync.store';
import { Pick3AnalyticsRepository } from '../../domain/repositories/pick3-analytics.repository';
import { DrawsSnapshot } from '../../domain/models/latest-draws.model';

class FakeRepository {
    snapshots: DrawsSnapshot[] = [];
    syncCalls = 0;
    syncResult = 'OK TODO';
    snapshotError: Error | null = null;

    getDrawsSnapshot(_days?: number): Promise<DrawsSnapshot> {
        if (this.snapshotError) return Promise.reject(this.snapshotError);
        const next = this.snapshots.shift();
        return Promise.resolve(next ?? { ids: [], latest: null });
    }

    syncFromApi(): Promise<string> {
        this.syncCalls++;
        return Promise.resolve(this.syncResult);
    }

    // Resto de métodos del puerto no usados por SyncStore.
    getRecentDaysSummary = (() => Promise.reject(new Error('no usado'))) as any;
    getNumberHistory = (() => Promise.reject(new Error('no usado'))) as any;
    getConsecutiveAnalysis = (() => Promise.reject(new Error('no usado'))) as any;
    getDaySummary = (() => Promise.reject(new Error('no usado'))) as any;
    getDateSummary = (() => Promise.reject(new Error('no usado'))) as any;
    recordDraw = (() => Promise.reject(new Error('no usado'))) as any;
}

function setup(): { store: SyncStore; repo: FakeRepository } {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        providers: [
            SyncStore,
            { provide: Pick3AnalyticsRepository, useClass: FakeRepository }
        ]
    });
    const store = TestBed.inject(SyncStore);
    const repo = TestBed.inject(Pick3AnalyticsRepository) as unknown as FakeRepository;
    return { store, repo };
}

describe('SyncStore', () => {
    it('empieza en idle y no está ocupado', () => {
        const { store } = setup();

        expect(store.status()).toBe('idle');
        expect(store.isBusy()).toBeFalse();
    });

    it('detecta tiradas nuevas y termina en success', fakeAsync(() => {
        const { store, repo } = setup();
        repo.snapshots = [
            { ids: [1, 2], latest: null }, // foto inicial
            { ids: [1, 2, 3], latest: null },
            { ids: [1, 2, 3, 4], latest: null },
            { ids: [1, 2, 3, 4], latest: null }, // estable
            { ids: [1, 2, 3, 4], latest: null },
            { ids: [1, 2, 3, 4], latest: null }
        ];

        const done = store.start();
        tick(5_000); // consulta 1: 3 ids
        flushMicrotasks();
        tick(5_000); // consulta 2: 4 ids (cambia, estable se reinicia)
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        done.then(() => void 0);
        tick(1_000);

        expect(store.status()).toBe('success');
        expect(store.newDraws()).toBe(2);
        expect(store.dataVersion()).toBe(1);
        expect(repo.syncCalls).toBe(1);
    }));

    it('termina en no-changes si pasan los tiempos sin novedades', fakeAsync(() => {
        const { store, repo } = setup();
        repo.snapshots = [{ ids: [1, 2], latest: null }]; // siempre los mismos ids

        const done = store.start();
        // 36 polls de 5 s = 180 s
        for (let i = 0; i < 36; i++) {
            tick(5_000);
            flushMicrotasks();
        }
        done.then(() => void 0);
        tick(1_000);

        expect(store.status()).toBe('no-changes');
        expect(store.dataVersion()).toBe(0);
    }));

    it('falla al iniciar si la respuesta no empieza por OK', fakeAsync(() => {
        const { store, repo } = setup();
        repo.snapshots = [{ ids: [1], latest: null }];
        repo.syncResult = '<html>index.html</html>';

        // El repositorio HTTP valida; aquí simulamos que syncFromApi lanza.
        repo.syncFromApi = () => Promise.reject(new Error('Respuesta inesperada del servidor de sincronización'));

        const done = store.start();
        tick(100);
        flushMicrotasks();
        done.then(() => void 0);
        tick(1_000);

        expect(store.status()).toBe('error');
        expect(store.errorMessage()).toContain('inesperada');
        void repo;
    }));

    it('pasa a error tras 3 consultas fallidas seguidas', fakeAsync(() => {
        const { store, repo } = setup();
        repo.snapshots = [{ ids: [1], latest: null }];

        const done = store.start();
        tick(5_000);
        flushMicrotasks();
        // A partir de aquí todas las consultas fallan.
        repo.snapshotError = new Error('caída de red');
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        done.then(() => void 0);
        tick(1_000);

        expect(store.status()).toBe('error');
    }));

    it('un fallo aislado no aborta el seguimiento', fakeAsync(() => {
        const { store, repo } = setup();
        repo.snapshots = [
            { ids: [1], latest: null }, // inicial
            { ids: [1], latest: null }, // poll 1 OK
            { ids: [1], latest: null } // poll 2 OK
        ];

        const done = store.start();
        tick(5_000);
        flushMicrotasks();
        repo.snapshotError = new Error('fallo puntual');
        tick(5_000); // poll fallido
        flushMicrotasks();
        repo.snapshotError = null;
        repo.snapshots = [
            { ids: [1, 9], latest: null },
            { ids: [1, 9], latest: null },
            { ids: [1, 9], latest: null },
            { ids: [1, 9], latest: null }
        ];
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        tick(5_000);
        flushMicrotasks();
        done.then(() => void 0);
        tick(1_000);

        expect(store.status()).toBe('success');
        expect(store.newDraws()).toBe(1);
    }));

    it('ignora un segundo clic mientras está ocupado', fakeAsync(() => {
        const { store, repo } = setup();
        repo.snapshots = [{ ids: [1], latest: null }];

        const first = store.start();
        expect(store.isBusy()).toBeTrue();
        const second = store.start(); // no debe hacer nada

        second.then(() => void 0);
        tick(1_000);
        expect(repo.syncCalls).toBe(1);
        void first;
        tick(200_000);
    }));
});