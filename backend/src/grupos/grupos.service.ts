import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Grupo } from './entities/grupo.entity';
import { TestAssignment } from './entities/test-assignment.entity';
import { User } from '../auth/entities/user.entity';
import { Test } from '../tests/entities/test.entity';
import { CreateGrupoDto } from './dto/create-grupo.dto';
import { UpdateGrupoDto } from './dto/update-grupo.dto';
import { AssignTestDto } from './dto/assign-test.dto';
import type { AssignmentPageDto } from './dto/assignment-page.dto';

@Injectable()
export class GruposService implements OnModuleInit {
  private readonly logger = new Logger(GruposService.name);

  constructor(
    @InjectRepository(Grupo)
    private gruposRepository: Repository<Grupo>,
    @InjectRepository(TestAssignment)
    private assignmentsRepository: Repository<TestAssignment>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Test)
    private testsRepository: Repository<Test>,
  ) {}

  async onModuleInit() {
    await this.seedGrupos();
  }

  private async seedGrupos() {
    try {
      const count = await this.gruposRepository.count();
      if (count > 0) {
        this.logger.log('Ya existen grupos, seed omitido');
        return;
      }

      this.logger.log('Creando grupos de facultades ULEAM...');

      const facultades = [
        {
          nombre: 'Facultad de Ciencias Empresariales',
          descripcion:
            'Administración, Contabilidad, Negocios Internacionales, Marketing',
        },
        {
          nombre: 'Facultad de Ingeniería',
          descripcion:
            'Sistemas Computacionales, Civil, Industrial, Electrónica',
        },
        {
          nombre: 'Facultad de Medicina',
          descripcion: 'Medicina, Enfermería, Odontología',
        },
        {
          nombre: 'Facultad de Derecho',
          descripcion: 'Derecho y Ciencias Políticas',
        },
        {
          nombre: 'Facultad de Psicología',
          descripcion:
            'Psicología Clínica, Psicología Educativa, Neuropsicología',
        },
        {
          nombre: 'Facultad de Ciencias Sociales',
          descripcion: 'Trabajo Social, Comunicación, Sociología',
        },
        {
          nombre: 'Facultad de Educación',
          descripcion: 'Pedagogía, Educación Inicial, Educación Básica',
        },
        {
          nombre: 'Facultad de Bellas Artes',
          descripcion: 'Artes Plásticas, Diseño Gráfico, Música',
        },
        {
          nombre: 'Estudiantes Generales',
          descripcion:
            'Estudiantes sin facultad asignada o en proceso de admisión',
        },
      ];

      for (const grupo of facultades) {
        await this.gruposRepository.save(this.gruposRepository.create(grupo));
      }

      this.logger.log(
        `Seed completado: ${facultades.length} grupos de facultades creados`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Error en seed de grupos: ${msg}`);
    }
  }

  create(createGrupoDto: CreateGrupoDto) {
    const grupo = this.gruposRepository.create(createGrupoDto);
    return this.gruposRepository.save(grupo);
  }

  findAll() {
    return this.gruposRepository.find({ order: { id: 'ASC' } });
  }

  async findOne(id: number) {
    const grupo = await this.gruposRepository.findOne({ where: { id } });
    if (!grupo) throw new NotFoundException(`El grupo con ID ${id} no existe`);
    return grupo;
  }

  async update(id: number, updateGrupoDto: UpdateGrupoDto) {
    const grupo = await this.findOne(id);
    Object.assign(grupo, updateGrupoDto);
    return this.gruposRepository.save(grupo);
  }

  async remove(id: number) {
    return this.gruposRepository.manager.transaction(async (manager) => {
      const grupo = await manager.findOne(Grupo, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!grupo)
        throw new NotFoundException(`El grupo con ID ${id} no existe`);
      await manager.update(User, { grupoId: id }, { grupoId: null });
      return manager.remove(Grupo, grupo);
    });
  }

  async getGrupoStudents(grupoId: number) {
    await this.findOne(grupoId);
    const students = await this.usersRepository.find({
      where: { grupoId, rol: 'student' },
      select: { id: true, nombre: true, email: true },
      order: { nombre: 'ASC', id: 'ASC' },
    });
    return students.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      email: s.email,
    }));
  }

  async getGrupoStudentCount(grupoId: number) {
    return this.usersRepository.count({ where: { grupoId, rol: 'student' } });
  }

  async getGrupoTests(grupoId: number) {
    await this.findOne(grupoId);
    const assignments = await this.assignmentsRepository.find({
      where: { grupoId },
      relations: ['test'],
    });
    return assignments
      .filter((a) => a.test)
      .map((a) => ({
        assignmentId: a.id,
        id: a.test.id,
        nombre: a.test.nombre,
        tipo: a.test.tipo,
        activo: a.test.activo,
      }));
  }

  async assignTest({ testId, grupoIds, estudianteIds }: AssignTestDto) {
    const groups = [...new Set(grupoIds ?? [])];
    const students = [...new Set(estudianteIds ?? [])];
    if (!groups.length && !students.length) {
      throw new BadRequestException(
        'Debes especificar al menos un grupo o un estudiante',
      );
    }
    return this.assignmentsRepository.manager.transaction(async (manager) => {
      const test = await manager.findOne(Test, {
        where: { id: testId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!test) throw new NotFoundException('El cuestionario no existe');
      if (
        test.tipo === 'PERSONALIZADO' &&
        (test.versionPublicada === null ||
          process.env.EVALUATION_WORKFLOW !== '1')
      ) {
        throw new BadRequestException(
          'Solo se pueden asignar cuestionarios personalizados publicados y habilitados.',
        );
      }
      if (
        groups.length &&
        (await manager.countBy(Grupo, { id: In(groups) })) !== groups.length
      ) {
        throw new BadRequestException('Hay grupos que no existen');
      }
      if (
        students.length &&
        (await manager.countBy(User, { id: In(students), rol: 'student' })) !==
          students.length
      ) {
        throw new BadRequestException(
          'Los destinatarios deben ser estudiantes existentes',
        );
      }
      const assigned = await manager.findBy(TestAssignment, { testId });
      const pending = [
        ...groups
          .filter((id) => !assigned.some((row) => row.grupoId === id))
          .map((grupoId) => ({ testId, grupoId })),
        ...students
          .filter((id) => !assigned.some((row) => row.estudianteId === id))
          .map((estudianteId) => ({ testId, estudianteId })),
      ];
      const assignments = await manager.save(TestAssignment, pending);
      return { created: assignments.length, assignments };
    });
  }

  async getTestAssignments(
    testId: number,
    { kind, limit, after, recipientId, search }: AssignmentPageDto,
  ) {
    if (testId < 1 || testId > 2_147_483_647) {
      throw new BadRequestException('Identificador de cuestionario inválido.');
    }
    const [table, column] =
      kind === 'grupo' ? ['grupos', '"grupoId"'] : ['users', '"estudianteId"'];
    type Recipient = { id: number; nombre: string; assignmentId: number };
    const [{ data, total }] = await this.assignmentsRepository.query<
      Array<{ data: Recipient[]; total: number }>
    >(
      `WITH matching AS NOT MATERIALIZED (
        SELECT r.id, r.nombre, a.id AS "assignmentId"
        FROM test_assignments a JOIN ${table} r ON r.id = a.${column}
        WHERE a."testId" = $1
          AND ($2::integer IS NULL OR a.${column} = $2)
          AND ($3::text IS NULL OR strpos(lower(r.nombre), lower($3)) > 0)
      ), page AS (
        SELECT * FROM matching WHERE "assignmentId" > $4
        ORDER BY "assignmentId" LIMIT $5
      )
      SELECT (SELECT count(*)::int FROM matching) AS total,
        coalesce((SELECT json_agg(page ORDER BY "assignmentId") FROM page), '[]') AS data`,
      [testId, recipientId ?? null, search || null, after, limit + 1],
    );
    const visible = data.slice(0, limit);
    return {
      data: visible,
      total,
      limit,
      next: data.length > limit ? visible[limit - 1].assignmentId : null,
    };
  }

  async removeAssignment(assignmentId: number) {
    const assignment = await this.assignmentsRepository.findOne({
      where: { id: assignmentId },
    });
    if (!assignment) throw new NotFoundException('La asignación no existe');
    return this.assignmentsRepository.remove(assignment);
  }

  async removeTestAssignments(testId: number) {
    const assignments = await this.assignmentsRepository.find({
      where: { testId },
    });
    await this.assignmentsRepository.remove(assignments);
    return { removed: assignments.length };
  }

  async isTestAvailableForStudent(
    testId: number,
    studentId: number,
  ): Promise<boolean> {
    const student = await this.usersRepository.findOne({
      where: { id: studentId },
    });

    const directAssignment = await this.assignmentsRepository.findOne({
      where: { testId, estudianteId: studentId },
    });
    if (directAssignment) return true;

    if (student?.grupoId) {
      const groupAssignment = await this.assignmentsRepository.findOne({
        where: { testId, grupoId: student.grupoId },
      });
      if (groupAssignment) return true;
    }

    return false;
  }
}
