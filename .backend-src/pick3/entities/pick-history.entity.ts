import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('tb_pick3_history')
export class PickHistoryEntity {
  @PrimaryColumn({ type: 'varchar' })
  number!: string;

  @Column({ type: 'jsonb', default: {} })
  countNumberNext!: Record<string, number>;

  @Column({ type: 'jsonb', default: {} })
  countNumberBefore!: Record<string, number>;

  @Column({ type: 'jsonb', default: {} })
  countDecenaNext!: Record<string, number>;

  @Column({ type: 'jsonb', default: {} })
  countDecenaBefore!: Record<string, number>;

  @Column({ type: 'jsonb', default: {} })
  countUnidadNext!: Record<string, number>;

  @Column({ type: 'jsonb', default: {} })
  countUnidadBefore!: Record<string, number>;

  @Column({ type: 'int', nullable: true })
  lastNumber!: number | null;

  @Column({ type: 'int', nullable: true })
  beforeNumber!: number | null;

  @Column({ type: 'timestamp', nullable: true })
  lastDate!: Date | string | null;
}
