import {
  Controller,
  ConflictException,
  Res,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
} from '@nestjs/common';
import { TestsService } from './tests.service';
import { CreateTestDto } from './dto/create-test.dto';
import { UpdateTestDto } from './dto/update-test.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../auth/entities/user.entity';
import type { Response } from 'express';
import {
  EvaluationError,
  prepareCatalog,
} from '../resultados/evaluation-engine';

@Controller('tests')
export class TestsController {
  constructor(private readonly testsService: TestsService) {}

  @Roles(['admin'])
  @Get()
  findAll() {
    return this.testsService.findAll();
  }

  @Roles(['student'])
  @Get('available')
  findAvailable(@CurrentUser() user: User) {
    return this.testsService.findAvailable(user);
  }

  @Get(':id/preguntas')
  async findPreguntas(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (user.rol === 'admin') return this.testsService.findPreguntas(id);

    const test = await this.testsService.assertStudentAccess(id, user);
    const questions = await this.testsService.findPreguntas(id);
    try {
      const catalog = prepareCatalog(id, test.tipo, questions);
      response.setHeader('X-Catalog-Version', catalog.version);
    } catch (error) {
      if (!(error instanceof EvaluationError)) throw error;
      throw new ConflictException(error.message);
    }
    return questions;
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return user.rol === 'student'
      ? this.testsService.assertStudentAccess(id, user)
      : this.testsService.findOne(id);
  }

  @Roles(['admin'])
  @Post()
  create(@Body() createTestDto: CreateTestDto) {
    return this.testsService.create(createTestDto);
  }

  @Roles(['admin'])
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateTestDto: UpdateTestDto,
  ) {
    return this.testsService.update(id, updateTestDto);
  }

  @Roles(['admin'])
  @Patch(':id/toggle')
  toggle(@Param('id', ParseIntPipe) id: number) {
    return this.testsService.toggleActivo(id);
  }

  @Roles(['admin'])
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.testsService.remove(id);
  }
}
