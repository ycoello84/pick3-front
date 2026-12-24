import { DrawShift, SampleConfidence, TargetDraw } from '../../domain/models/consecutive-analysis.model';

export type TagSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

export interface ConfidenceMeta {
    label: string;
    severity: TagSeverity;
    hint: string;
}

/** Semáforo de confianza estadística según el tamaño muestral. */
export function confidenceMeta(confidence: SampleConfidence, n: number): ConfidenceMeta {
    switch (confidence) {
        case 'HIGH':
            return { label: 'Confianza alta', severity: 'success', hint: `Muestra amplia (n = ${n}). Alta fiabilidad estadística.` };
        case 'MEDIUM':
            return { label: 'Confianza media', severity: 'info', hint: `Tendencia moderada (n = ${n}).` };
        case 'LOW':
            return { label: 'Confianza baja', severity: 'warn', hint: `Muestra pequeña (n = ${n}). Apóyate en decenas y unidades.` };
        default:
            return { label: 'Sin antecedentes', severity: 'secondary', hint: 'Esta secuencia no tiene antecedentes con un tercer sorteo.' };
    }
}

export function shiftLabel(shift: DrawShift): string {
    return shift === 'DIA' ? 'Día' : 'Noche';
}

export function targetDrawFromShift(shift: DrawShift): TargetDraw {
    return shift === 'DIA' ? 'dia' : 'noche';
}

/** Fecha local de hoy en formato 'YYYY-MM-DD'. */
export function todayIso(now: Date = new Date()): string {
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${m}-${d}`;
}

/** Terminal de exactamente 2 dígitos ('98'), o null si el texto no lo es. */
export function normalizeTerminal(raw: string | null | undefined): string | null {
    const value = (raw ?? '').trim();
    return /^\d{2}$/.test(value) ? value : null;
}

export function parseTargetDraw(raw: string | null | undefined): TargetDraw {
    return raw === 'dia' || raw === 'noche' ? raw : 'all';
}
