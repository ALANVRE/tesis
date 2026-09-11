import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Test } from '../../tests/entities/test.entity';
import { Grupo } from './grupo.entity';
import { User } from '../../auth/entities/user.entity';

@Entity('test_assignments')
export class TestAssignment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  testId: number;

  @Column({ type: 'int', nullable: true })
  grupoId: number;

  @Column({ type: 'int', nullable: true })
  estudianteId: number;

  @ManyToOne(() => Test, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'testId' })
  test: Test;

  @ManyToOne(() => Grupo, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'grupoId' })
  grupo: Grupo;

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'estudianteId' })
  estudiante: User;

  @CreateDateColumn()
  fechaAsignacion: Date;
}
