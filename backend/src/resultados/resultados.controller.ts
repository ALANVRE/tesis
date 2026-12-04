import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { ResultadosService } from './resultados.service';
import { CreateResultadoDto } from './dto/create-resultado.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../auth/entities/user.entity';
import { TestsService } from '../tests/tests.service';

@Controller('resultados')
export class ResultadosController {
  constructor(
    private readonly resultadosService: ResultadosService,
    private readonly testsService: TestsService,
  ) {}

  @Roles(['student'])
  @Post()
  async create(@Body() dto: CreateResultadoDto, @CurrentUser() user: User) {
    const test = await this.testsService.assertStudentAccess(dto.testId, user);
    const result = await this.resultadosService.create({
      ...dto,
      estudiante: user.nombre,
      testNombre: test.nombre,
      tipo: test.tipo,
    });
    return { id: result.id };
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
