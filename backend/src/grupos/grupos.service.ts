import { Injectable, Logger, NotFoundException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Grupo } from './entities/grupo.entity';
import { TestAssignment } from './entities/test-assignment.entity';
import { User } from '../auth/entities/user.entity';
import { Test } from '../tests/entities/test.entity';
import { CreateGrupoDto } from './dto/create-grupo.dto';
import { UpdateGrupoDto } from './dto/update-grupo.dto';
import { AssignTestDto } from './dto/assign-test.dto';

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
        { nombre: 'Facultad de Ciencias Empresariales', descripcion: 'Administración, Contabilidad, Negocios Internacionales, Marketing' },
        { nombre: 'Facultad de Ingeniería', descripcion: 'Sistemas Computacionales, Civil, Industrial, Electrónica' },
        { nombre: 'Facultad de Medicina', descripcion: 'Medicina, Enfermería, Odontología' },
        { nombre: 'Facultad de Derecho', descripcion: 'Derecho y Ciencias Políticas' },
        { nombre: 'Facultad de Psicología', descripcion: 'Psicología Clínica, Psicología Educativa, Neuropsicología' },
        { nombre: 'Facultad de Ciencias Sociales', descripcion: 'Trabajo Social, Comunicación, Sociología' },
        { nombre: 'Facultad de Educación', descripcion: 'Pedagogía, Educación Inicial, Educación Básica' },
        { nombre: 'Facultad de Bellas Artes', descripcion: 'Artes Plásticas, Diseño Gráfico, Música' },
        { nombre: 'Estudiantes Generales', descripcion: 'Estudiantes sin facultad asignada o en proceso de admisión' },
      ];

      for (const grupo of facultades) {
        await this.gruposRepository.save(this.gruposRepository.create(grupo));
      }

      this.logger.log(`Seed completado: ${facultades.length} grupos de facultades creados`);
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
    const grupo = await this.findOne(id);
    await this.usersRepository.update({ grupoId: id }, { grupoId: null });
    return this.gruposRepository.remove(grupo);
  }

  async getGrupoStudents(grupoId: number) {
    await this.findOne(grupoId);
    const students = await this.usersRepository.find({
      where: { grupoId, rol: 'student' },
      order: { nombre: 'ASC' },
    });
    return students.map(s => ({ id: s.id, nombre: s.nombre, email: s.email }));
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
      .filter(a => a.test)
      .map(a => ({
        assignmentId: a.id,
        id: a.test!.id,
        nombre: a.test!.nombre,
        tipo: a.test!.tipo,
        activo: a.test!.activo,
      }));
  }

  async assignTest(assignDto: AssignTestDto) {
    const hasGroups = assignDto.grupoIds && assignDto.grupoIds.length > 0;
    const hasStudents = assignDto.estudianteIds && assignDto.estudianteIds.length > 0;

    if (!hasGroups && !hasStudents) {
      throw new BadRequestException('Debes especificar al menos un grupo o un estudiante');
    }

    const created: TestAssignment[] = [];

    if (hasGroups) {
      for (const grupoId of assignDto.grupoIds!) {
        const existing = await this.assignmentsRepository.findOne({
          where: { testId: assignDto.testId, grupoId },
        });
        if (!existing) {
          const assignment = this.assignmentsRepository.create({
            testId: assignDto.testId,
            grupoId,
          });
          created.push(await this.assignmentsRepository.save(assignment));
        }
      }
    }

    if (hasStudents) {
      for (const estudianteId of assignDto.estudianteIds!) {
        const existing = await this.assignmentsRepository.findOne({
          where: { testId: assignDto.testId, estudianteId },
        });
        if (!existing) {
          const assignment = this.assignmentsRepository.create({
            testId: assignDto.testId,
            estudianteId,
          });
          created.push(await this.assignmentsRepository.save(assignment));
        }
      }
    }

    return { created: created.length, assignments: created };
  }

  async getTestAssignments(testId: number) {
    const assignments = await this.assignmentsRepository.find({
      where: { testId },
      relations: ['grupo', 'estudiante'],
    });

    const grupos = assignments
      .filter(a => a.grupo)
      .map(a => ({ id: a.grupo!.id, nombre: a.grupo!.nombre, assignmentId: a.id }));

    const estudiantes = assignments
      .filter(a => a.estudiante)
      .map(a => ({ id: a.estudiante!.id, nombre: a.estudiante!.nombre, email: a.estudiante!.email, assignmentId: a.id }));

    return { grupos, estudiantes };
  }

  async removeAssignment(assignmentId: number) {
    const assignment = await this.assignmentsRepository.findOne({ where: { id: assignmentId } });
    if (!assignment) throw new NotFoundException('La asignación no existe');
    return this.assignmentsRepository.remove(assignment);
  }

  async removeTestAssignments(testId: number) {
    const assignments = await this.assignmentsRepository.find({ where: { testId } });
    await this.assignmentsRepository.remove(assignments);
    return { removed: assignments.length };
  }

  async isTestAvailableForStudent(testId: number, studentId: number): Promise<boolean> {
    const student = await this.usersRepository.findOne({ where: { id: studentId } });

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
