import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export type DrawFilter = 'all' | 'dia' | 'noche';

@Injectable({ providedIn: 'root' })
export class GlobalContextStore {
  private readonly router = inject(Router);

  readonly drawFilter = signal<DrawFilter>('all');

  readonly lastSearchNumber = signal<string | null>(null);

  setDrawFilter(filter: DrawFilter): void {
    this.drawFilter.set(filter);
    void this.router.navigate([], {
      queryParams: { draw: filter },
      queryParamsHandling: 'merge'
    });
  }

  setLastSearchNumber(number: string | null): void {
    this.lastSearchNumber.set(number);
  }

  constructor() {
    const saved = localStorage.getItem('pick3:drawFilter');
    if (saved === 'all' || saved === 'dia' || saved === 'noche') {
      this.drawFilter.set(saved as DrawFilter);
    }
  }

  persist(filter: DrawFilter): void {
    localStorage.setItem('pick3:drawFilter', filter);
  }
}
