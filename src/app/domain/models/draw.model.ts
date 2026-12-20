export type DrawType = 'MIDDAY' | 'EVENING';

export interface Draw {
  id: number;
  drawDate: string;
  drawType: DrawType;
  number: string;
  centena: number;
  decena: number;
  unidad: number;
  fireball?: number;
  createdAt: string;
}

export interface CreateDrawRequest {
  drawDate: string;
  drawType: DrawType;
  number: string;
  fireball?: number;
}
