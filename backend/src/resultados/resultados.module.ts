import { WorkflowController } from '../evaluaciones/workflow.controller';
import { EvaluationWorkflow } from '../evaluaciones/workflow.service';
import { TestsModule } from '../tests/tests.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResultadosService } from './resultados.service';
import { ResultadosController } from './resultados.controller';
import { Resultado } from './entities/resultado.entity';
import { EvaluationAttempt } from './entities/evaluation-attempt.entity';
import { EvaluationCatalog } from './entities/evaluation-catalog.entity';
import { EvaluationAttemptsService } from './evaluation-attempts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Resultado, EvaluationAttempt, EvaluationCatalog]),
    TestsModule,
  ],
  controllers: [ResultadosController, WorkflowController],
  providers: [ResultadosService, EvaluationAttemptsService, EvaluationWorkflow],
})
export class ResultadosModule {}
