import { Roles } from '../auth/decorators/roles.decorator';
import {
  Controller,
  Get,
  GoneException,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { TestsService } from '../tests/tests.service';
import { PreguntasService } from './preguntas.service';
import { CreatePreguntaDto } from './dto/create-pregunta.dto';
import { UpdatePreguntaDto } from './dto/update-pregunta.dto';

@Roles(['admin'])
@Controller('preguntas')
export class PreguntasController {
  constructor(
    private readonly preguntasService: PreguntasService,
    private readonly tests: TestsService,
  ) {}

  private async guardTest(testId: number) {
    await this.tests.assertLegacyEditable(testId);
  }

  private async guardQuestion(id: number) {
    await this.guardTest((await this.preguntasService.findOne(id)).testId);
  }

  @Post()
  async create(@Body() createDto: CreatePreguntaDto) {
    await this.guardTest(createDto.testId);
    return this.preguntasService.create(createDto);
  }

  @Get()
  findByTest(@Query('testId') testId: string) {
    if (!testId) return [];
    return this.preguntasService.findByTest(+testId);
  }

  @Post('bulk')
  bulkRetired(): never {
    throw new GoneException(
      'La carga masiva se retiró. Usa el editor versionado de cuestionarios.',
    );
  }

  @Delete('test/:testId')
  async removeAllByTest(@Param('testId', ParseIntPipe) testId: number) {
    await this.guardTest(testId);
    return this.preguntasService.removeAllByTest(testId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.preguntasService.findOne(+id);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdatePreguntaDto,
  ) {
    await this.guardQuestion(id);
    if (updateDto.testId !== undefined) await this.guardTest(updateDto.testId);
    return this.preguntasService.update(id, updateDto);
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.guardQuestion(id);
    return this.preguntasService.remove(id);
  }

  @Post(':id/move-up')
  async moveUp(@Param('id', ParseIntPipe) id: number) {
    await this.guardQuestion(id);
    return this.preguntasService.moveUp(id);
  }

  @Post(':id/move-down')
  async moveDown(@Param('id', ParseIntPipe) id: number) {
    await this.guardQuestion(id);
    return this.preguntasService.moveDown(id);
  }
}
