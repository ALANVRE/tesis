import { CustomQuestionnairesController } from '../evaluaciones/custom.controller';
import { CustomQuestionnaires } from '../evaluaciones/custom.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TestsService } from './tests.service';
import { TestsController } from './tests.controller';
import { Test } from './entities/test.entity';
import { TestAssignment } from '../grupos/entities/test-assignment.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';

import {
  QuestionnaireDraft,
  QuestionnairePublication,
} from './entities/questionnaire-revision.entity';
import { QuestionnaireRevisionsController } from './questionnaire-revisions.controller';
import { QuestionnaireRevisionsService } from './questionnaire-revisions.service';

import { QuestionnaireSummaryController } from './questionnaire-summary.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Test,
      TestAssignment,
      Pregunta,
      QuestionnaireDraft,
      QuestionnairePublication,
    ]),
  ],
  controllers: [
    TestsController,
    QuestionnaireRevisionsController,
    QuestionnaireSummaryController,
    CustomQuestionnairesController,
  ],
  providers: [
    TestsService,
    QuestionnaireRevisionsService,
    CustomQuestionnaires,
  ],
  exports: [TestsService],
})
export class TestsModule {}
