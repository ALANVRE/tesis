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

@Controller('resultados')
export class ResultadosController {
  constructor(
    private readonly resultadosService: ResultadosService,
    private readonly attempts: EvaluationAttemptsService,
  ) {}

  @Roles(['student'])
  @Post('intentos')
  start(@Body() dto: StartAttemptDto, @CurrentUser() user: User) {
    return this.attempts.start(dto, user);
  }

  @Roles(['student'])
  @Get('intentos/:id')
  findAttempt(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: User,
  ) {
    return this.attempts.find(id, user);
  }

  @Roles(['student'])
  @Post()
  create(@Body() dto: CreateResultadoDto, @CurrentUser() user: User) {
    return this.attempts.submit(dto, user);
  }

  @Roles(['admin'])
  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('tipo') tipo?: string,
    @Query('search') search?: string,
    @Query('fechaInicio') fechaInicio?: string,
    @Query('fechaFin') fechaFin?: string,
  ) {
    return this.resultadosService.findAllPaginated({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      tipo,
      search,
      fechaInicio,
      fechaFin,
    });
  }
}
