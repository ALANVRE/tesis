import { isRetiredPassword } from './auth.config';
import { Grupo } from '../grupos/entities/grupo.entity';
import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private jwtService: JwtService,
    @InjectRepository(Grupo)
    private groupsRepository: Repository<Grupo>,
  ) {}

  async onModuleInit() {
    const email = process.env.INITIAL_ADMIN_EMAIL;
    const password = process.env.INITIAL_ADMIN_PASSWORD;
    if (!email || !password) return;
    if (await this.usersRepository.existsBy({ rol: 'admin' })) return;

    await this.usersRepository
      .createQueryBuilder()
      .insert()
      .values({
        email,
        nombre: 'Administrador',
        password: await bcrypt.hash(password, 12),
        rol: 'admin',
      })
      .orIgnore()
      .execute();

    if (!(await this.usersRepository.existsBy({ rol: 'admin' }))) {
      throw new Error('El correo de inicialización ya pertenece a otra cuenta');
    }
  }

  async login(loginDto: LoginDto) {
    if (
      Buffer.byteLength(loginDto.password) > 72 ||
      isRetiredPassword(loginDto.password)
    ) {
      throw new UnauthorizedException('Credenciales inválidas');
    }
    const user = await this.usersRepository.findOne({
      where: { email: loginDto.email },
    });
    if (!user || (user.rol !== 'admin' && user.rol !== 'student')) {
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

  private generateToken(user: User) {
    const payload = {
      sub: user.id,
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
    return students.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      email: s.email,
      grupoId: s.grupoId,
    }));
  }

  async assignStudentToGroup(studentId: number, grupoId: number | null) {
    const student = await this.usersRepository.findOne({
      where: { id: studentId, rol: 'student' },
    });
    if (!student)
      throw new NotFoundException(
        `Estudiante con ID ${studentId} no encontrado`,
      );
    if (
      grupoId !== null &&
      !(await this.groupsRepository.existsBy({ id: grupoId }))
    ) {
      throw new NotFoundException('Grupo no encontrado');
    }
    student.grupoId = grupoId;
    await this.usersRepository.save(student);
    return {
      id: student.id,
      nombre: student.nombre,
      email: student.email,
      grupoId: student.grupoId,
    };
  }
}
