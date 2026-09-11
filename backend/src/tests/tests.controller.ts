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
import { TestsService } from './tests.service';
import { CreateTestDto } from './dto/create-test.dto';
import { UpdateTestDto } from './dto/update-test.dto';
import { Public } from '../auth/decorators/public.decorator';

@Controller('tests')
export class TestsController {
  constructor(private readonly testsService: TestsService) {}

  @Public()
  @Get()
  findAll() {
    return this.testsService.findAll();
  }

  @Public()
  @Get('available')
  findAvailable(@Query('studentId') studentId?: string) {
    return this.testsService.findAvailable(studentId ? +studentId : undefined);
  }

  @Public()
  @Get(':id/preguntas')
  findPreguntas(@Param('id') id: string) {
    return this.testsService.findPreguntas(+id);
  }

  @Public()
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.testsService.findOne(+id);
  }

  @Post()
  create(@Body() createTestDto: CreateTestDto) {
    return this.testsService.create(createTestDto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateTestDto: UpdateTestDto) {
    return this.testsService.update(+id, updateTestDto);
  }

  @Public()
  @Patch(':id/toggle')
  toggle(@Param('id') id: string) {
    return this.testsService.toggleActivo(+id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.testsService.remove(+id);
  }
}
