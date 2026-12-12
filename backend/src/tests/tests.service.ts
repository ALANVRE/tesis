import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, QueryFailedError } from 'typeorm';
import type { EntityManager } from 'typeorm';
import chasideQuestions from '../resultados/data/chaside_questions.json';
import ghqQuestions from '../resultados/data/ghq28_questions.json';
import { EvaluationCatalog } from '../resultados/entities/evaluation-catalog.entity';
import { Test } from './entities/test.entity';
import { assertUnpublishedAccess } from './questionnaire-revisions.service';
import { CreateTestDto } from './dto/create-test.dto';
import { UpdateTestDto } from './dto/update-test.dto';
import { TestAssignment } from '../grupos/entities/test-assignment.entity';
import { User } from '../auth/entities/user.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';

@Injectable()
export class TestsService implements OnModuleInit {
  private readonly logger = new Logger(TestsService.name);

  constructor(
    @InjectRepository(Test)
    private testsRepository: Repository<Test>,
    @InjectRepository(Pregunta)
    private preguntasRepository: Repository<Pregunta>,
  ) {}

  async onModuleInit() {
    try {
      await this.seedTests();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Error fatal en onModuleInit: ${msg}`);
    }
  }

  private async seedTests() {
    const testsBase = [
      {
        nombre: 'Test de Orientación Vocacional',
        descripcion:
          'Evaluación vocacional CHASIDE — 98 preguntas para identificar el área profesional más afín al perfil del estudiante.',
        activo: true,
        tiempo: '30 min',
        preguntas: 98,
        tipo: 'CHASIDE',
      },
      {
        nombre: 'Cuestionario de Salud General',
        descripcion:
          'Evaluación GHQ-28 de salud mental — 28 preguntas distribuidas en 4 subescalas: síntomas psicosomáticos, ansiedad, disfunción social y depresión.',
        activo: true,
        tiempo: '15 min',
        preguntas: 28,
        tipo: 'GHQ28',
      },
    ];

    for (const testData of testsBase) {
      try {
        const existing = await this.testsRepository.findOne({
          where: { tipo: testData.tipo },
          order: { id: 'ASC' },
        });
        const test = existing ?? (await this.testsRepository.save(testData));
        if (
          test.tipo === testData.tipo &&
          test.versionPublicada === null &&
          (await this.countPreguntas(test.id)) === 0 &&
          !(await this.hasHistoricalCatalog(test.id))
        ) {
          await this.seedPreguntas(
            test.id,
            testData.tipo === 'CHASIDE' ? chasideQuestions : ghqQuestions,
          );
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `Error al crear/actualizar test "${testData.nombre}": ${msg}`,
        );
      }
    }
  }

  private async seedPreguntas(
    testId: number,
    questions: Array<Pick<Pregunta, 'texto' | 'opciones' | 'area' | 'tipo'>>,
  ) {
    const entities = questions.map(({ texto, opciones, area, tipo }, index) =>
      this.preguntasRepository.create({
        testId,
        texto,
        opciones,
        area,
        tipo,
        orden: index + 1,
      }),
    );
    await this.preguntasRepository.save(entities);
  }

  create(createTestDto: CreateTestDto) {
    const nuevoTest = this.testsRepository.create(createTestDto);
    return this.testsRepository.save(nuevoTest);
  }

  findAll() {
    return this.testsRepository.query<
      Array<Test & { versionFecha: Date | null }>
    >(`
      SELECT t.*, p."publicadoEn" AS "versionFecha" FROM tests t
      LEFT JOIN questionnaire_publications p ON p."testId"=t.id AND p.numero=t."versionPublicada"
      ORDER BY t.id
    `);
  }

  private assignmentRecipients(student: Pick<User, 'id' | 'grupoId'>) {
    return [
      { estudianteId: student.id },
      ...(student.grupoId ? [{ grupoId: student.grupoId }] : []),
    ];
  }

  findAvailable(student: Pick<User, 'id' | 'grupoId'>) {
    return this.testsRepository.query<Test[]>(
      `SELECT t.* FROM tests t WHERE t.activo
        AND (t.tipo <> 'PERSONALIZADO' OR ($3::boolean AND t."versionPublicada" IS NOT NULL)) AND EXISTS (
        SELECT 1 FROM test_assignments a WHERE a."testId" = t.id
          AND (a."estudianteId" = $1 OR a."grupoId" = $2)
      ) ORDER BY t.id`,
      [
        student.id,
        student.grupoId || null,
        process.env.EVALUATION_WORKFLOW === '1',
      ],
    );
  }

  async assertStudentAccess(
    id: number,
    student: Pick<User, 'id' | 'grupoId'>,
    manager?: EntityManager,
  ) {
    if (!manager) {
      const test = (await this.findAvailable(student)).find(
        (item) => item.id === id,
      );
      if (!test) throw new ForbiddenException('Evaluación no disponible');
      return test;
    }

    // Keep the active test, the student's current group and a matching assignment stable until commit.
    const lock = { mode: 'pessimistic_read' } as const;
    const test = await manager.findOne(Test, {
      where: { id, activo: true },
      lock,
    });
    const owner = await manager.findOne(User, {
      where: { id: student.id, rol: 'student' },
      select: { id: true, grupoId: true },
      lock,
    });
    if (
      !test ||
      !owner ||
      (test.tipo === 'PERSONALIZADO' &&
        (test.versionPublicada === null ||
          process.env.EVALUATION_WORKFLOW !== '1'))
    )
      throw new ForbiddenException('Evaluación no disponible');
    const assignment = await manager.findOne(TestAssignment, {
      where: this.assignmentRecipients(owner).map((recipient) => ({
        testId: id,
        ...recipient,
      })),
      order: { id: 'ASC' },
      lock,
    });
    if (!assignment) throw new ForbiddenException('Evaluación no disponible');
    return test;
  }

  async findOne(id: number) {
    const test = await this.testsRepository.findOne({ where: { id } });
    if (!test) {
      throw new NotFoundException(`El test con ID ${id} no existe`);
    }
    return test;
  }

  async assertLegacyEditable(id: number): Promise<void> {
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new BadRequestException('Identificador de cuestionario inválido.');
    }
    const test = await this.findOne(id);
    assertUnpublishedAccess(test.tipo);
    if (
      test.versionPublicada !== null ||
      (await this.hasHistoricalCatalog(id))
    ) {
      throw new ConflictException(
        'El cuestionario tiene versiones registradas.',
      );
    }
  }

  private hasHistoricalCatalog(testId: number): Promise<boolean> {
    return this.testsRepository.manager.existsBy(EvaluationCatalog, { testId });
  }

  async update(id: number, updateTestDto: UpdateTestDto) {
    const test = await this.findOne(id);
    Object.assign(test, updateTestDto);
    return this.testsRepository.save(test);
  }

  async remove(id: number) {
    const test = await this.findOne(id);
    try {
      return await this.testsRepository.remove(test);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { constraint?: string }).constraint ===
          'fk_evaluation_attempt_test'
      ) {
        throw new ConflictException(
          'La evaluación tiene intentos registrados. Puedes desactivarla.',
        );
      }
      throw error;
    }
  }

  async toggleActivo(id: number) {
    const test = await this.findOne(id);
    test.activo = !test.activo;
    return this.testsRepository.save(test);
  }

  studentCatalog(id: number, student: Pick<User, 'id' | 'grupoId'>) {
    return this.testsRepository.manager.transaction(async (manager) => {
      const test = await this.assertStudentAccess(id, student, manager);
      const questions = await manager.find(Pregunta, {
        where: { testId: id },
        order: { orden: 'ASC', id: 'ASC' },
      });
      return { test, questions };
    });
  }

  async findPreguntas(id: number) {
    await this.findOne(id);
    return this.preguntasRepository.find({
      where: { testId: id },
      order: { orden: 'ASC', id: 'ASC' },
    });
  }

  async countPreguntas(testId: number) {
    return this.preguntasRepository.count({ where: { testId } });
  }

  async updatePreguntasCount(testId: number) {
    const count = await this.countPreguntas(testId);
    const test = await this.findOne(testId);
    test.preguntas = count;
    await this.testsRepository.save(test);
    return count;
  }
}
