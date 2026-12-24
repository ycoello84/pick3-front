import { Entity, PrimaryColumn, Column, UpdateDateColumn } from 'typeorm';

@Entity('pick3_number_stats')
export class Pick3NumberStat {
  @PrimaryColumn({ type: 'varchar', length: 3 })
  number: string;

  @Column({ type: 'int', default: 0 })
  drawsSinceLastSeen: number;

  @Column({ type: 'date', nullable: true })
  lastSeenDate: string;

  @Column({ type: 'varchar', length: 3, nullable: true })
  precededBy: string;

  @Column({ type: 'varchar', nullable: true }) // Propiedad agregada (Paso 2.1)
  draw: string;

  @Column({ type: 'int', default: 0 })
  totalOccurrences: number;

  @UpdateDateColumn()
  updatedAt: Date;
}
