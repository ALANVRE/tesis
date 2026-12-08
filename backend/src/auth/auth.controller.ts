import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  ParseIntPipe,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { AssignGroupDto } from './dto/assign-group.dto';
import { StudentPageDto } from './dto/student-page.dto';
import { Public } from './decorators/public.decorator';
import { Roles } from './decorators/roles.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import { User } from './entities/user.entity';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Public()
  @Post('sso')
  sso() {
    throw new ServiceUnavailableException('SSO institucional no configurado');
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    const { id, nombre, email, rol } = user;
    return { id, nombre, email, rol };
  }

  @Roles(['admin'])
  @Get('students/page')
  findStudentsPage(@Query() query: StudentPageDto) {
    return this.authService.findStudentsPage(query);
  }

  @Roles(['admin'])
  @Patch('students/:id/grupo')
  assignStudentToGroup(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AssignGroupDto,
  ) {
    return this.authService.assignStudentToGroup(id, body.grupoId);
  }
}
