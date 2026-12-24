/* eslint-disable prettier/prettier */
export interface EntityHistory {
  countNumberNext: Record<string, number>;
  countNumberBefore: Record<string, number>;

  countDecenaNext: Record<string, number>;
  countDecenaBefore: Record<string, number>;

  countUnidadNext: Record<string, number>;
  countUnidadBefore: Record<string, number>;

  lastNumber: number | null;
  beforeNumber: number | null;
  lastDate: string | Date;
}