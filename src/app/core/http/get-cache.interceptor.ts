import { inject } from '@angular/core';
import { HttpEvent, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

interface CacheEntry {
  data: unknown;
  expiry: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, CacheEntry>();

export const getCacheInterceptor: HttpInterceptorFn = (req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> => {
  if (req.method !== 'GET') {
    return next(req);
  }

  const key = req.urlWithParams;
  const entry = cache.get(key);
  const now = Date.now();

  if (entry && entry.expiry > now) {
    return next(req);
  }

  return next(req).pipe(
    tap((event) => {
      if (event && (event as any).body !== undefined) {
        cache.set(key, { data: (event as any).body, expiry: now + CACHE_TTL_MS });
      }
    })
  );
};

export function invalidateCache(): void {
  cache.clear();
}
