export const API_ENDPOINTS = {
  RECENT_DAYS_SUMMARY: '/api/pick3/summary/recent-days',
  NUMBER_HISTORY: (number: string) => `/api/pick3/history/${number}`,
  CONSECUTIVE: '/api/pick3/consecutive',
  DAY_SUMMARY: (day: string) => `/api/pick3/summary/day/${day}`,
  DATE_SUMMARY: '/api/pick3/summary/date',
  RECORD_DRAW: '/api/pick3/draw',
  /** POST: sincroniza y responde solo cuando termina (con el resultado completo). */
  SYNC: '/api/pick3/sync',
  SYNC_STATUS: '/api/pick3/sync/status',
  /** Server-Sent Events con el progreso en vivo. */
  SYNC_STREAM: '/api/pick3/sync/stream'
} as const;
