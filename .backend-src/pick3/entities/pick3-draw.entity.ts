import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum DrawType {
  MIDDAY = 'MIDDAY',
  EVENING = 'EVENING',
}

@Entity('pick3_draws')
@Index(['drawDate', 'drawType'], { unique: true })
export class Pick3Draw {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  drawDate: string;

  @Column({ type: 'enum', enum: DrawType })
  drawType: DrawType;

  @Column({ type: 'varchar', length: 3 })
  number: string;

  @Column({ type: 'int', nullable: true })
  fireball: number;

  @CreateDateColumn()
  createdAt: Date;
}
