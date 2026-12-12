import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import type { User } from '../auth/entities/user.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';
import { TestsService } from '../tests/tests.service';
import type { CreateResultadoDto } from './dto/create-resultado.dto';
import type { StartAttemptDto } from './dto/start-attempt.dto';
import { EvaluationAttempt } from './entities/evaluation-attempt.entity';
import { EvaluationCatalog } from './entities/evaluation-catalog.entity';
import { Resultado } from './entities/resultado.entity';
import {
  calculateResult,
  EvaluationError,
  prepareCatalog,
} from './evaluation-engine';

function checked<T>(work: () => T): T {
  try {
    return work();
  } catch (error) {
    if (!(error instanceof EvaluationError)) throw error;
    if (error.kind === 'answers') throw new BadRequestException(error.message);
    throw new ConflictException(error.message);
  }
}

export function sameSubmission(
  stored: Readonly<Record<string, string | string[]>>,
  submitted: Readonly<Record<string, unknown>>,
): boolean {
  const entries = Object.entries(submitted);
  return (
    entries.length === Object.keys(stored).length &&
    entries.every(
      ([id, answer]) => Object.hasOwn(stored, id) && stored[id] === answer,
    )
  );
}

function attemptStatus(
  attempt: EvaluationAttempt,
  result?: Pick<Resultado, 'id' | 'fechaFinalizacion'> | null,
) {
  return {
    id: attempt.id,
    testId: attempt.testId,
    versionCatalogo: attempt.versionCatalogo,
    versionPublicada: attempt.versionPublicada ?? null,
    iniciadoEn: attempt.iniciadoEn,
    venceEn: attempt.venceEn ?? null,
    estado: result ? 'completado' : 'abierto',
    resultadoId: result?.id ?? null,
    finalizadoEn: result?.fechaFinalizacion ?? null,
  };
}

@Injectable()
export class EvaluationAttemptsService {
  constructor(
    private readonly database: DataSource,
    private readonly tests: TestsService,
  ) {}

  private async guardLegacyWrites(
    manager: EntityManager,
    studentId: number,
    testId: number,
  ) {
    const [managed] = await manager.query<{ present: boolean }[]>(
      'SELECT EXISTS (SELECT 1 FROM evaluation_participations WHERE "studentId"=$1 AND "testId"=$2) AS present',
      [studentId, testId],
    );
    if (managed.present) {
      throw new ConflictException(
        'La evaluación requiere el flujo de reanudación habilitado.',
      );
    }
  }

  start(dto: StartAttemptDto, student: User) {
    return this.database.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1,$2)', [
        student.id,
        dto.testId,
      ]);
      await this.guardLegacyWrites(manager, student.id, dto.testId);
      const test = await this.tests.assertStudentAccess(
        dto.testId,
        student,
        manager,
      );
      const questions = await manager.findBy(Pregunta, { testId: test.id });
      const catalog = checked(() =>
        prepareCatalog(test.id, test.tipo, questions),
      );
      if (
        dto.versionCatalogo !== catalog.version ||
        (dto.versionPublicada !== undefined &&
          dto.versionPublicada !== (test.versionPublicada ?? null))
      ) {
        throw new ConflictException(
          'Las preguntas cambiaron. Vuelve a cargar la evaluación',
        );
      }

      await manager
        .createQueryBuilder()
        .insert()
        .into(EvaluationCatalog)
        .values({
          version: catalog.version,
          testId: test.id,
          instrumento: catalog.type,
          preguntas: [...catalog.questions.values()],
        })
        .orIgnore()
        .execute();

      const attempt = await manager.save(
        manager.create(EvaluationAttempt, {
          id: randomUUID(),
          studentId: student.id,
          testId: test.id,
          testNombre: test.nombre,
          versionCatalogo: catalog.version,
          versionPublicada: test.versionPublicada ?? null,
        }),
      );
      return attemptStatus(attempt);
    });
  }

  async find(id: string, student: User) {
    const attempt = await this.database.manager.findOneBy(EvaluationAttempt, {
      id,
      studentId: student.id,
    });
    if (!attempt) throw new NotFoundException('Intento no encontrado');
    const result = await this.database.manager.findOne(Resultado, {
      where: { attemptId: attempt.id },
      select: { id: true, fechaFinalizacion: true },
    });
    return attemptStatus(attempt, result);
  }

  submit(dto: CreateResultadoDto, student: User) {
    return this.database.transaction('READ COMMITTED', async (manager) => {
      const attempt = await manager.findOne(EvaluationAttempt, {
        where: { id: dto.attemptId, studentId: student.id },
      });
      if (!attempt) throw new NotFoundException('Intento no encontrado');
      await manager.query('SELECT pg_advisory_xact_lock($1,$2)', [
        student.id,
        attempt.testId,
      ]);

      const result = await manager.findOne(Resultado, {
        where: { attemptId: attempt.id },
        select: { id: true, respuestas: true },
      });
      if (result) {
        if (!sameSubmission(result.respuestas, dto.respuestas)) {
          throw new ConflictException(
            'El intento ya tiene un resultado con respuestas diferentes',
          );
        }
        return { id: result.id };
      }

      await this.guardLegacyWrites(manager, student.id, attempt.testId);
      await this.tests.assertStudentAccess(attempt.testId, student, manager);
      const snapshot = await manager.findOneByOrFail(EvaluationCatalog, {
        version: attempt.versionCatalogo,
        testId: attempt.testId,
      });
      const perfil = checked(() => {
        const catalog = prepareCatalog(
          attempt.testId,
          snapshot.instrumento,
          snapshot.preguntas,
        );
        return calculateResult(
          catalog,
          attempt.versionCatalogo,
          dto.respuestas,
        );
      });
      const saved = await manager.save(
        manager.create(Resultado, {
          attemptId: attempt.id,
          estudiante: student.nombre,
          testId: attempt.testId,
          testNombre: attempt.testNombre,
          respuestas: dto.respuestas,
          perfilVocacional: perfil,
          tipo: snapshot.instrumento,
        }),
      );
      return { id: saved.id };
    });
  }
}
