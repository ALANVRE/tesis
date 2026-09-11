import { Injectable, Logger, UnauthorizedException, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { LoginDto } from './dto/login.dto';
import { SsoDto } from './dto/sso.dto';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private jwtService: JwtService,
  ) {}

  async onModuleInit() {
    await this.seedUsers();
  }

  private async seedUsers() {
    try {
      const adminExists = await this.usersRepository.findOne({ where: { rol: 'admin' } });
      if (adminExists) {
        this.logger.log('Ya existe un usuario admin, seed omitido');
        return;
      }

      this.logger.log('Creando usuarios de prueba...');

      const users = [
        {
          email: 'admin@uleam.edu.ec',
          nombre: 'Administrador',
          password: await bcrypt.hash('admin123', 10),
          rol: 'admin' as const,
        },
        {
          email: 'estudiante1@uleam.edu.ec',
          nombre: 'Carlos Pérez',
          password: await bcrypt.hash('estudiante123', 10),
          rol: 'student' as const,
        },
        {
          email: 'estudiante2@uleam.edu.ec',
          nombre: 'María López',
          password: await bcrypt.hash('estudiante123', 10),
          rol: 'student' as const,
        },
      ];

      for (const userData of users) {
        const exists = await this.usersRepository.findOne({ where: { email: userData.email } });
        if (!exists) {
          const user = this.usersRepository.create(userData);
          await this.usersRepository.save(user);
          this.logger.log(`Usuario creado: ${userData.email} (${userData.rol})`);
        }
      }

      this.logger.log('Seed de usuarios completado');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Error en seed de usuarios: ${msg}`);
    }
  }

  async login(loginDto: LoginDto) {
    const user = await this.usersRepository.findOne({
      where: { email: loginDto.email },
    });
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );
    if (!passwordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    return this.generateToken(user);
  }

  async sso(ssoDto: SsoDto) {
    const email = ssoDto.email ?? `estudiante-${Date.now()}@uleam.edu.ec`;
    let user = await this.usersRepository.findOne({ where: { email } });

    if (!user) {
      const defaultPassword = await bcrypt.hash('uleam2024', 10);
      user = this.usersRepository.create({
        email,
        nombre: ssoDto.nombre ?? 'Estudiante',
        password: defaultPassword,
        rol: 'student',
        grupoId: ssoDto.grupoId,
      });
      user = await this.usersRepository.save(user);
    } else if (ssoDto.grupoId && !user.grupoId) {
      user.grupoId = ssoDto.grupoId;
      user = await this.usersRepository.save(user);
    }

    return this.generateToken(user);
  }

  private generateToken(user: User) {
    const payload = {
      sub: user.id,
      email: user.email,
      rol: user.rol,
      grupoId: user.grupoId,
    };

    return {
      token: this.jwtService.sign(payload),
      usuario: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        rol: user.rol,
      },
    };
  }

  async findAllStudents() {
    const students = await this.usersRepository.find({
      where: { rol: 'student' },
      order: { nombre: 'ASC' },
    });
    return students.map(s => ({
      id: s.id,
      nombre: s.nombre,
      email: s.email,
      grupoId: s.grupoId,
    }));
  }

  async assignStudentToGroup(studentId: number, grupoId: number | null) {
    const student = await this.usersRepository.findOne({ where: { id: studentId } });
    if (!student) throw new NotFoundException(`Estudiante con ID ${studentId} no encontrado`);
    student.grupoId = grupoId;
    await this.usersRepository.save(student);
    return { id: student.id, nombre: student.nombre, email: student.email, grupoId: student.grupoId };
  }
}
