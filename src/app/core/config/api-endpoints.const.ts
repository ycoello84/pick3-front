export const API_ENDPOINTS = {
  RECENT_DAYS_SUMMARY: '/api/pick3/summary/recent-days',
  NUMBER_HISTORY: (number: string) => `/api/pick3/history/${number}`,
  CONSECUTIVE: '/api/pick3/consecutive',
  DAY_SUMMARY: (day: string) => `/api/pick3/summary/day/${day}`,
  DATE_SUMMARY: '/api/pick3/summary/date',
  RECORD_DRAW: '/api/pick3/draw',
  SYNC_FROM_API: '/api/pick3/get-from-api'
} as const;
