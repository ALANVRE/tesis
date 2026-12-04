import {
  Controller,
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
  ) {
    if (user.rol === 'student')
      await this.testsService.assertStudentAccess(id, user);
    return this.testsService.findPreguntas(id);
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
