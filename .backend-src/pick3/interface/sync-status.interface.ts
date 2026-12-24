export type SyncJobState = 'IDLE' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';

export interface ISyncDrawSnapshot {
    id: number;
    fecha: string; // YYYY-MM-DD
    dia: string; // Ej. 'Martes'
    draw: 'Dia' | 'Noche'; // Turno normalizado
    fijo: string; // 3 dígitos, ej. '168'
    number2Digits: string; // 2 dígitos clave, ej. '68'
    decena: number;
    unidad: number;
}

export interface IActiveDecisionContext {
    penultimateDraw: ISyncDrawSnapshot | null; // Sorteo D1 -> parámetro :first
    latestDraw: ISyncDrawSnapshot | null; // Sorteo D2 -> parámetro :second
    areStrictlyConsecutive: boolean; // Validado con areConsecutiveDraws(D1, D2)
    expectedNextTurn: {
        // Sorteo D3 sobre el cual se tomará la decisión
        expectedDate: string;
        expectedDraw: 'Dia' | 'Noche';
    } | null;
}

export interface ISyncProgressEvent {
    state: SyncJobState;
    percentage: number;
    message: string;
    currentBatch: number;
    totalBatches: number;
    insertedNew: number;
    skippedExisting: number;
    result?: ISyncExecutionResult;
}

export interface ISyncExecutionResult {
    syncId: string;
    state: SyncJobState;
    mode: 'INCREMENTAL' | 'CUSTOM_RANGE';
    startedAt: string;
    finishedAt: string;
    durationMs: number;
    range: { fromDate: string; toDate: string };
    metrics: {
        batchesRequested: number;
        batchesFailed: number;
        fetchedFromApi: number;
        uniqueEvaluated: number;
        insertedNew: number;
        skippedExisting: number;
    };
    errors: string[];
    decisionContext: IActiveDecisionContext;
}

export interface ISyncStatusResponse {
    state: SyncJobState;
    progress: ISyncProgressEvent | null;
    lastResult: ISyncExecutionResult | null;
    decisionContext: IActiveDecisionContext;
}

export interface ISyncOptions {
    fromDate?: string; // YYYY-MM-DD
    toDate?: string; // YYYY-MM-DD
    year?: number;
}
