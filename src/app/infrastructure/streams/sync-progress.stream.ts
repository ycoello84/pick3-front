import { InjectionToken } from '@angular/core';
import { API_ENDPOINTS } from '../../core/config/api-endpoints.const';
import { SyncProgress } from '../../domain/models/sync.model';
import { Pick3AnalyticsMapper } from '../mappers/pick3-analytics.mapper';

/**
 * Abre el stream de progreso de la sincronización (Server-Sent Events) y devuelve
 * la función que lo cierra. Es "best effort": si falla, la sincronización sigue
 * funcionando igual, solo se pierde la barra de progreso real.
 */
export type SyncProgressStream = (onProgress: (progress: SyncProgress) => void) => () => void;

const SYNC_EVENT_NAMES = ['RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED'] as const;

export const openSyncEventSource: SyncProgressStream = (onProgress) => {
  if (typeof EventSource === 'undefined') return () => undefined;

  const source = new EventSource(API_ENDPOINTS.SYNC_STREAM);
  const handler = (event: Event): void => {
    try {
      const data = JSON.parse((event as MessageEvent<string>).data);
      onProgress(Pick3AnalyticsMapper.toSyncProgress(data));
    } catch {
      // Evento mal formado: se ignora, el resultado final llega por la respuesta HTTP.
    }
  };
  // El backend emite eventos con nombre (el estado), no el evento genérico "message".
  for (const name of SYNC_EVENT_NAMES) source.addEventListener(name, handler);
  source.onerror = () => source.close();

  return () => source.close();
};

/** Inyectable para poder sustituirlo en las pruebas. */
export const SYNC_PROGRESS_STREAM = new InjectionToken<SyncProgressStream>('SYNC_PROGRESS_STREAM', {
  providedIn: 'root',
  factory: () => openSyncEventSource
});
