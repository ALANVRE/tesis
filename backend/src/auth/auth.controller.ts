import { Controller, Get, Post, Patch, Param, Body } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { SsoDto } from './dto/sso.dto';
import { Public } from './decorators/public.decorator';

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
  sso(@Body() ssoDto: SsoDto) {
    return this.authService.sso(ssoDto);
  }

  @Get('students')
  findAllStudents() {
    return this.authService.findAllStudents();
  }

  @Patch('students/:id/grupo')
  assignStudentToGroup(@Param('id') id: string, @Body('grupoId') grupoId: number | null) {
    return this.authService.assignStudentToGroup(+id, grupoId);
  }
}
