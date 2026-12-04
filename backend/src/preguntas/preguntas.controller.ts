import { Roles } from '../auth/decorators/roles.decorator';
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { PreguntasService } from './preguntas.service';
import { CreatePreguntaDto } from './dto/create-pregunta.dto';
import { UpdatePreguntaDto } from './dto/update-pregunta.dto';

@Roles(['admin'])
@Controller('preguntas')
export class PreguntasController {
  constructor(private readonly preguntasService: PreguntasService) {}

  @Post()
  create(@Body() createDto: CreatePreguntaDto) {
    return this.preguntasService.create(createDto);
  }

  @Get()
  findByTest(@Query('testId') testId: string) {
    if (!testId) return [];
    return this.preguntasService.findByTest(+testId);
  }

  @Post('bulk')
  bulkCreate(@Body() dtos: CreatePreguntaDto[]) {
    return this.preguntasService.bulkCreate(dtos);
  }

  @Delete('test/:testId')
  removeAllByTest(@Param('testId') testId: string) {
    return this.preguntasService.removeAllByTest(+testId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.preguntasService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateDto: UpdatePreguntaDto) {
    return this.preguntasService.update(+id, updateDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.preguntasService.remove(+id);
  }

  @Post(':id/move-up')
  moveUp(@Param('id') id: string) {
    return this.preguntasService.moveUp(+id);
  }

  @Post(':id/move-down')
  moveDown(@Param('id') id: string) {
    return this.preguntasService.moveDown(+id);
  }
}
