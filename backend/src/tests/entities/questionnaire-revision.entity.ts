import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { DraftContentDto } from '../dto/questionnaire-draft.dto';

@Entity('questionnaire_drafts')
export class QuestionnaireDraft {
  @PrimaryColumn('int')
  testId: number;

  @Column('uuid')
  revision: string;

  @Column({ type: 'int', nullable: true })
  baseVersion: number | null;

  @Column('jsonb')
  contenido: DraftContentDto;

  @Column('int')
  actualizadoPor: number;

  @Column('timestamptz')
  actualizadoEn: Date;
}

@Entity('questionnaire_publications')
export class QuestionnairePublication {
  @PrimaryColumn('int')
  testId: number;

  @PrimaryColumn('int')
  numero: number;

  @Column({ type: 'varchar', length: 64 })
  versionCatalogo: string;

  @Column('jsonb')
  contenido: DraftContentDto;

  @Column({ type: 'int', nullable: true })
  publicadoPor: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  publicadoEn: Date | null;

  @Column('text')
  resumen: string;
}
