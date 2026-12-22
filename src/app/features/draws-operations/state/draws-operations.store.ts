import { Injectable, computed, inject, signal } from '@angular/core';
import { Pick3AnalyticsRepository } from '../../../domain/repositories/pick3-analytics.repository';
import { Draw, CreateDrawRequest } from '../../../domain/models/draw.model';

@Injectable({ providedIn: 'root' })
export class DrawsOperationsStore {
  private readonly repository = inject(Pick3AnalyticsRepository);

  readonly recording = signal<boolean>(false);
  readonly lastDraw = signal<Draw | null>(null);
  readonly error = signal<string | null>(null);

  async recordDraw(request: CreateDrawRequest): Promise<Draw | null> {
    this.recording.set(true);
    this.error.set(null);
    try {
      const draw = await this.repository.recordDraw(request);
      this.lastDraw.set(draw);
      return draw;
    } catch (err: any) {
      this.error.set(err?.error?.message || err?.message || 'Error al registrar el sorteo');
      return null;
    } finally {
      this.recording.set(false);
    }
  }

  clearError(): void { this.error.set(null); }
}
