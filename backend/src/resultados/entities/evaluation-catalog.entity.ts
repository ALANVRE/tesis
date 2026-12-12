import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { Pregunta } from '../../preguntas/entities/pregunta.entity';

export type SnapshotQuestion = Pick<
  Pregunta,
  'id' | 'testId' | 'texto' | 'opciones' | 'area' | 'tipo' | 'orden'
>;

@Entity('evaluation_catalogs')
export class EvaluationCatalog {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  version: string;

  @Column({ type: 'int' })
  testId: number;

  @Column({ type: 'varchar', length: 30 })
  instrumento: 'CHASIDE' | 'GHQ28' | 'PERSONALIZADO';

  @Column({ type: 'jsonb' })
  preguntas: SnapshotQuestion[];
}
