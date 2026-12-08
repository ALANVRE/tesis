import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('evaluation_attempts')
export class EvaluationAttempt {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  studentId: number;

  @Column({ type: 'int' })
  testId: number;

  @Column({ type: 'varchar', length: 150 })
  testNombre: string;

  @Column({ type: 'varchar', length: 64 })
  versionCatalogo: string;

  @Column({ type: 'int', nullable: true })
  versionPublicada: number | null;

  @Column({ type: 'timestamptz', default: () => 'clock_timestamp()' })
  iniciadoEn: Date;

  @Column({ type: 'timestamptz', nullable: true })
  venceEn: Date | null;
}
