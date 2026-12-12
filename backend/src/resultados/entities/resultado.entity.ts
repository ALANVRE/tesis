import {
  Entity,
  ManyToOne,
  JoinColumn,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

import { EvaluationAttempt } from './evaluation-attempt.entity';

@Entity('resultados')
export class Resultado {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 150 })
  estudiante: string;

  @Column({ type: 'int' })
  testId: number;

  @Column({ type: 'varchar', length: 150 })
  testNombre: string;

  @Column({ type: 'json' })
  respuestas: Record<string, string | string[]>;

  @Column({ type: 'jsonb', nullable: true })
  resumenPersonalizado: {
    puntuado: boolean;
    obtenido: number | null;
    maximo: number | null;
  } | null;

  @Column({ type: 'json', nullable: true })
  perfilVocacional: unknown;

  @Column({ type: 'varchar', length: 30, nullable: true })
  tipo: string;

  @Column({ type: 'uuid', nullable: true, unique: true })
  attemptId: string | null;

  @ManyToOne(() => EvaluationAttempt)
  @JoinColumn({ name: 'attemptId' })
  intento?: EvaluationAttempt | null;

  @CreateDateColumn()
  fechaFinalizacion: Date;
}
