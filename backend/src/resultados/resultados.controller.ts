import { EvaluationWorkflow } from '../evaluaciones/workflow.service';
import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ResultadosService } from './resultados.service';
import { CreateResultadoDto } from './dto/create-resultado.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../auth/entities/user.entity';
import { EvaluationAttemptsService } from './evaluation-attempts.service';
import { StartAttemptDto } from './dto/start-attempt.dto';
import { ResultadosQueryDto } from './dto/resultados-query.dto';

@Controller('resultados')
export class ResultadosController {
  constructor(
    private readonly resultadosService: ResultadosService,
    private readonly attempts: EvaluationAttemptsService,
    private readonly workflow: EvaluationWorkflow,
  ) {}

  @Roles(['student'])
  @Post('intentos')
  start(@Body() dto: StartAttemptDto, @CurrentUser() user: User) {
    if (process.env.EVALUATION_WORKFLOW === '1') {
      return this.workflow.start(dto.testId, user, dto);
    }
    return this.attempts.start(dto, user);
  }

  @Roles(['student'])
  @Get('intentos/:id')
  findAttempt(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: User,
  ) {
    if (process.env.EVALUATION_WORKFLOW === '1') {
      return this.workflow.status(id, user);
    }
    return this.attempts.find(id, user);
  }

  @Roles(['student'])
  @Post()
  create(@Body() dto: CreateResultadoDto, @CurrentUser() user: User) {
    if (process.env.EVALUATION_WORKFLOW === '1') {
      return this.workflow.finish(dto.attemptId, user, null, dto.respuestas);
    }
    return this.attempts.submit(dto, user);
  }

  @Roles(['admin'])
  @Get()
  findAll(@Query() query: ResultadosQueryDto) {
    return this.resultadosService.findAllPaginated(query);
  }
}
