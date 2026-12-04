import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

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
  respuestas: Record<string, string>;

  @Column({ type: 'json', nullable: true })
  perfilVocacional: any;

  @Column({ type: 'varchar', length: 30, nullable: true })
  tipo: string;

  @Column({ type: 'uuid', nullable: true, unique: true })
  attemptId: string | null;

  @CreateDateColumn()
  fechaFinalizacion: Date;
}
