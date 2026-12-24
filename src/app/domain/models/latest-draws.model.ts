export interface LatestDraw {
    id: number;
    date: string; // YYYY-MM-DD
    shift: 'DIA' | 'NOCHE';
    number: string; // "520"
    terminal: string; // "20"
}

export interface DrawsSnapshot {
    ids: number[];
    latest: LatestDraw | null;
}
