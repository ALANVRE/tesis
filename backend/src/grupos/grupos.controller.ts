import { Roles } from '../auth/decorators/roles.decorator';
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { GruposService } from './grupos.service';
import { CreateGrupoDto } from './dto/create-grupo.dto';
import { UpdateGrupoDto } from './dto/update-grupo.dto';
import { AssignTestDto } from './dto/assign-test.dto';
import { AssignmentPageDto } from './dto/assignment-page.dto';

@Roles(['admin'])
@Controller('grupos')
export class GruposController {
  constructor(private readonly gruposService: GruposService) {}

  @Post()
  create(@Body() createGrupoDto: CreateGrupoDto) {
    return this.gruposService.create(createGrupoDto);
  }

  @Get()
  findAll() {
    return this.gruposService.findAll();
  }

  @Post('assignments')
  assignTest(@Body() assignDto: AssignTestDto) {
    return this.gruposService.assignTest(assignDto);
  }

  @Get('assignments/:testId')
  getTestAssignments(
    @Param('testId', ParseIntPipe) testId: number,
    @Query() query: AssignmentPageDto,
  ) {
    return this.gruposService.getTestAssignments(testId, query);
  }

  @Delete('assignments/:assignmentId')
  removeAssignment(@Param('assignmentId') assignmentId: string) {
    return this.gruposService.removeAssignment(+assignmentId);
  }

  @Delete('assignments/test/:testId')
  removeTestAssignments(@Param('testId') testId: string) {
    return this.gruposService.removeTestAssignments(+testId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.gruposService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateGrupoDto: UpdateGrupoDto) {
    return this.gruposService.update(+id, updateGrupoDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.gruposService.remove(+id);
  }

  @Get(':id/students')
  getGrupoStudents(@Param('id') id: string) {
    return this.gruposService.getGrupoStudents(+id);
  }

  @Get(':id/tests')
  getGrupoTests(@Param('id') id: string) {
    return this.gruposService.getGrupoTests(+id);
  }
}
