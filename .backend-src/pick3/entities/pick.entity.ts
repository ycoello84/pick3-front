import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('tb_pick3')
export class PickEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  _id!: string;

  @Column()
  tstamp!: string;

  @Column()
  dia!: string;

  @Column({ type: 'timestamp' })
  fecha!: Date;

  @Column({ type: 'date' })
  fechaExacta!: Date;

  @Column()
  fijo!: string;

  @Column()
  centena!: number;

  @Column()
  decena!: number;

  @Column()
  unidad!: number;

  @Column()
  suma!: string;

  @Column()
  corrido!: string;

  @Column()
  corrido1!: string;

  @Column()
  corrido2!: string;

  @Column()
  fireball!: string;

  @Column()
  draw!: string;

  @Column()
  idPick!: string;

  @Column()
  createAt!: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  registred!: Date;
}
