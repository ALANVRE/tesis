import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '../auth/entities/user.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';
import { TestsService } from '../tests/tests.service';
import {
  calculateResult,
  EvaluationError,
  prepareCatalog,
} from '../resultados/evaluation-engine';
import { EvaluationAttempt } from '../resultados/entities/evaluation-attempt.entity';
import {
  EvaluationCatalog,
  SnapshotQuestion,
} from '../resultados/entities/evaluation-catalog.entity';
import { Resultado } from '../resultados/entities/resultado.entity';
import {
  Answers,
  CUSTOM,
  CustomDraft,
  Question,
  customScore,
  validateCustomAnswers,
} from './model';

interface Participation {
  attemptId: string | null;
  conflicto: boolean;
}
interface Slice {
  respuestas: Answers;
  ultimaPregunta: string | null;
  revision: number;
  actualizadoEn: Date | null;
  operacionId: string | null;
  huellaOperacion: string | null;
}
type Move =
  | { draft: CustomDraft; questions: Question[] }
  | {
      legacy: ReturnType<typeof prepareCatalog>;
      questions: SnapshotQuestion[];
    };
const empty: Slice = {
  respuestas: {},
  ultimaPregunta: null,
  revision: 0,
  actualizadoEn: null,
  operacionId: null,
  huellaOperacion: null,
};
type Change = {
  revision: number;
  operacionId: string;
  cambios: Record<string, unknown>;
  ultimaPregunta: string;
};
const stateSql = `CASE WHEN p.conflicto THEN 'conflicto' WHEN auth.id IS NOT NULL THEN 'pendiente'
  WHEN r.id IS NOT NULL THEN 'finalizado' WHEN a.id IS NULL THEN 'pendiente'
  WHEN a."venceEn" <= clock_timestamp() THEN 'agotado' ELSE 'en_progreso' END`;
const stateJoins = `
  LEFT JOIN evaluation_participations p ON p."studentId"=s."studentId" AND p."testId"=s."testId"
  LEFT JOIN evaluation_attempts a ON a.id=p."attemptId"
  LEFT JOIN evaluation_catalogs c ON c.version=a."versionCatalogo" AND c."testId"=s."testId"
  LEFT JOIN evaluation_attempt_progress pr ON pr."attemptId"=a.id
  LEFT JOIN resultados r ON r."attemptId"=a.id
  LEFT JOIN evaluation_retry_authorizations auth ON auth."studentId"=s."studentId" AND auth."testId"=s."testId" AND auth."consumidoPor" IS NULL`;
const progressFields = `CASE WHEN auth.id IS NOT NULL THEN NULL ELSE a.id END AS "intentoId",
  CASE WHEN auth.id IS NULL THEN a."versionPublicada" END AS "versionIntento",
  CASE WHEN auth.id IS NULL THEN a."iniciadoEn" END AS "iniciadoEn",
  CASE WHEN auth.id IS NULL THEN a."venceEn" END AS "venceEn",
  CASE WHEN auth.id IS NULL THEN pr."actualizadoEn" END AS "actualizadoEn",
  CASE WHEN auth.id IS NULL THEN r."fechaFinalizacion" END AS "finalizadoEn",
  CASE WHEN auth.id IS NOT NULL THEN 0
    WHEN json_typeof(r.respuestas)='object' THEN (SELECT count(*)::int FROM json_object_keys(r.respuestas))
    ELSE (SELECT count(*)::int FROM jsonb_object_keys(pr.respuestas)) END AS respondidas,
  CASE WHEN auth.id IS NULL THEN COALESCE(jsonb_array_length(c.preguntas),t.preguntas) ELSE t.preguntas END AS total`;

function completion<
  T extends { estado: string; respondidas: number; total: number },
>(row: T) {
  const porcentajeRespuestas =
    row.total > 0 ? Math.round((100 * row.respondidas) / row.total) : 0;
  return {
    ...row,
    porcentajeRespuestas,
    porcentaje: row.estado === 'finalizado' ? 100 : porcentajeRespuestas,
  };
}

@Injectable()
export class EvaluationWorkflow {
  constructor(
    private readonly db: DataSource,
    private readonly tests: TestsService,
  ) {}

  private async lock(
    manager: EntityManager,
    studentId: number,
    testId: number,
  ) {
    await manager.query('SELECT pg_advisory_xact_lock($1,$2)', [
      studentId,
      testId,
    ]);
  }

  private async participation(
    manager: EntityManager,
    studentId: number,
    testId: number,
  ) {
    const args = [studentId, testId];
    let [row] = await manager.query<Participation[]>(
      'SELECT "attemptId",conflicto FROM evaluation_participations WHERE "studentId"=$1 AND "testId"=$2',
      args,
    );
    if (row) return row;
    // Reconcile attempts created while the compatibility mode was active.
    const prior = await manager.query<{ id: string; done: boolean }[]>(
      `
      SELECT a.id,r.id IS NOT NULL AS done FROM evaluation_attempts a
      LEFT JOIN resultados r ON r."attemptId"=a.id
      WHERE a."studentId"=$1 AND a."testId"=$2
      ORDER BY r."fechaFinalizacion" DESC NULLS LAST,a."iniciadoEn" DESC,a.id DESC LIMIT 2
    `,
      args,
    );
    const conflict = prior.length > 1 && prior.some((item) => !item.done);
    [row] = await manager.query<Participation[]>(
      `
      INSERT INTO evaluation_participations ("studentId","testId","attemptId",conflicto)
      VALUES ($1,$2,$3,$4) RETURNING "attemptId",conflicto
    `,
      [...args, conflict ? null : (prior[0]?.id ?? null), conflict],
    );
    return row;
  }

  private async pendingRetry(
    manager: EntityManager,
    studentId: number,
    testId: number,
  ) {
    const [row] = await manager.query<{ id: string }[]>(
      `
      SELECT id FROM evaluation_retry_authorizations WHERE "studentId"=$1 AND "testId"=$2 AND "consumidoPor" IS NULL
    `,
      [studentId, testId],
    );
    return row;
  }

  async available(student: User) {
    const rows = await this.db.query<
      Array<{ estado: string; respondidas: number; total: number }>
    >(
      `
      SELECT t.*,${stateSql} AS estado,${progressFields}
      FROM users u JOIN LATERAL (
        SELECT DISTINCT ta."testId",u.id AS "studentId" FROM test_assignments ta
        WHERE ta."estudianteId"=u.id OR ta."grupoId"=u."grupoId"
      ) s ON true JOIN tests t ON t.id=s."testId"
      ${stateJoins}
      WHERE u.id=$1 AND u.rol='student' AND t.activo AND (t.tipo<>'PERSONALIZADO' OR t."versionPublicada" IS NOT NULL)
      ORDER BY t.id
    `,
      [student.id],
    );
    return rows.map(completion);
  }

  start(
    testId: number,
    student: User,
    expected?: { versionCatalogo: string; versionPublicada?: number | null },
  ) {
    return this.db.transaction(async (manager) => {
      await this.lock(manager, student.id, testId);
      const test = await this.tests.assertStudentAccess(
        testId,
        student,
        manager,
      );
      const p = await this.participation(manager, student.id, testId);
      if (p.conflicto)
        throw new ConflictException(
          'El historial requiere revisión administrativa.',
        );
      const retry = await this.pendingRetry(manager, student.id, testId);
      if (p.attemptId && !retry) {
        const attempt = await manager.findOneByOrFail(EvaluationAttempt, {
          id: p.attemptId,
        });
        if (await manager.existsBy(Resultado, { attemptId: attempt.id })) {
          throw new ConflictException('La evaluación ya está finalizada.');
        }
        await this.ensureTime(manager, attempt);
        return this.receipt(attempt);
      }

      let version: string;
      let minutes: number | null = null;
      if (test.tipo === CUSTOM) {
        const [row] = await manager.query<
          { versionCatalogo: string; contenido: CustomDraft }[]
        >(
          'SELECT "versionCatalogo",contenido FROM questionnaire_publications WHERE "testId"=$1 AND numero=$2',
          [testId, test.versionPublicada],
        );
        if (!row)
          throw new ConflictException(
            'El cuestionario no tiene una versión publicada.',
          );
        version = row.versionCatalogo;
        minutes = row.contenido.durationMinutes;
      } else {
        const questions = await manager.findBy(Pregunta, { testId });
        const catalog = this.engine(() =>
          prepareCatalog(testId, test.tipo, questions),
        );
        version = catalog.version;
        await manager
          .createQueryBuilder()
          .insert()
          .into(EvaluationCatalog)
          .values({
            version,
            testId,
            instrumento: catalog.type,
            preguntas: [...catalog.questions.values()],
          })
          .orIgnore()
          .execute();
      }
      if (
        expected &&
        (expected.versionCatalogo !== version ||
          (expected.versionPublicada !== undefined &&
            expected.versionPublicada !== test.versionPublicada))
      ) {
        throw new ConflictException(
          'El cuestionario cambió. Vuelve a cargarlo.',
        );
      }
      const id = randomUUID();
      await manager.query(
        `
        INSERT INTO evaluation_attempts (id,"studentId","testId","testNombre","versionCatalogo","versionPublicada","venceEn")
        VALUES ($1,$2,$3,$4,$5,$6,clock_timestamp() + ($7::int * interval '1 minute'))
      `,
        [
          id,
          student.id,
          testId,
          test.nombre,
          version,
          test.versionPublicada,
          minutes,
        ],
      );
      await manager.query(
        'UPDATE evaluation_participations SET "attemptId"=$3 WHERE "studentId"=$1 AND "testId"=$2',
        [student.id, testId, id],
      );
      if (retry)
        await manager.query(
          'UPDATE evaluation_retry_authorizations SET "consumidoPor"=$2 WHERE id=$1',
          [retry.id, id],
        );
      return this.receipt(
        await manager.findOneByOrFail(EvaluationAttempt, { id }),
      );
    });
  }

  private receipt(a: EvaluationAttempt) {
    return {
      id: a.id,
      testId: a.testId,
      versionCatalogo: a.versionCatalogo,
      versionPublicada: a.versionPublicada,
      iniciadoEn: a.iniciadoEn,
      venceEn: a.venceEn,
      estado: 'abierto',
      resultadoId: null,
      finalizadoEn: null,
    };
  }

  private async ensureTime(manager: EntityManager, a: EvaluationAttempt) {
    if (!a.venceEn) return;
    const [{ expired }] = await manager.query<{ expired: boolean }[]>(
      'SELECT $1::timestamptz <= clock_timestamp() AS expired',
      [a.venceEn],
    );
    if (expired) throw new ConflictException('Tiempo agotado.');
  }

  private withAttempt<T>(
    id: string,
    student: User,
    run: (manager: EntityManager, a: EvaluationAttempt) => Promise<T>,
    allowCompletedReceipt = false,
  ) {
    return this.db.transaction(async (manager) => {
      const attempt = await manager.findOneBy(EvaluationAttempt, {
        id,
        studentId: student.id,
      });
      if (!attempt) throw new NotFoundException('Intento no encontrado.');
      await this.lock(manager, student.id, attempt.testId);
      await this.tests.assertStudentAccess(attempt.testId, student, manager);
      const p = await this.participation(manager, student.id, attempt.testId);
      if (
        p.conflicto ||
        (p.attemptId !== id &&
          !(
            allowCompletedReceipt &&
            (await manager.existsBy(Resultado, { attemptId: id }))
          ))
      ) {
        throw new ConflictException('El intento no está vigente.');
      }
      return run(manager, attempt);
    });
  }

  private async slice(manager: EntityManager, id: string): Promise<Slice> {
    const [row] = await manager.query<Slice[]>(
      'SELECT * FROM evaluation_attempt_progress WHERE "attemptId"=$1',
      [id],
    );
    return row ?? empty;
  }

  private async catalog(
    manager: EntityManager,
    a: EvaluationAttempt,
  ): Promise<Move> {
    const snapshot = await manager.findOneByOrFail(EvaluationCatalog, {
      version: a.versionCatalogo,
      testId: a.testId,
    });
    if (snapshot.instrumento === CUSTOM) {
      const [row] = await manager.query<{ contenido: CustomDraft }[]>(
        'SELECT contenido FROM questionnaire_publications WHERE "testId"=$1 AND numero=$2 AND "versionCatalogo"=$3',
        [a.testId, a.versionPublicada, a.versionCatalogo],
      );
      if (!row)
        throw new ConflictException(
          'El catálogo publicado no está disponible.',
        );
      return { draft: row.contenido, questions: row.contenido.questions };
    }
    const legacy = this.engine(() =>
      prepareCatalog(a.testId, snapshot.instrumento, snapshot.preguntas),
    );
    return { legacy, questions: [...legacy.questions.values()] };
  }

  status(id: string, student: User) {
    return this.withAttempt(id, student, async (manager, attempt) => {
      const result = await manager.findOne(Resultado, {
        where: { attemptId: id },
        select: { id: true, fechaFinalizacion: true },
      });
      return result
        ? {
            ...this.receipt(attempt),
            estado: 'completado',
            resultadoId: result.id,
            finalizadoEn: result.fechaFinalizacion,
          }
        : this.receipt(attempt);
    });
  }

  read(id: string, student: User) {
    return this.withAttempt(id, student, async (manager, attempt) => {
      const result = await manager.findOne(Resultado, {
        where: { attemptId: id },
        select: { id: true, fechaFinalizacion: true },
      });
      if (result)
        return {
          estado: 'finalizado',
          resultadoId: result.id,
          finalizadoEn: result.fechaFinalizacion,
        };
      await this.ensureTime(manager, attempt);
      const catalog = await this.catalog(manager, attempt);
      const saved = await this.slice(manager, id);
      const { respuestas, ultimaPregunta, revision, actualizadoEn } = saved;
      const custom = 'draft' in catalog ? catalog.draft : null;
      return {
        ...this.receipt(attempt),
        estado: 'en_progreso',
        nombre: attempt.testNombre,
        respuestas,
        ultimaPregunta,
        revision,
        actualizadoEn,
        instrumento: custom
          ? CUSTOM
          : 'legacy' in catalog
            ? catalog.legacy.type
            : null,
        instrucciones: custom?.instructions ?? '',
        duracionMinutos: custom?.durationMinutes ?? null,
        preguntas: custom
          ? custom.questions.map((q) => ({
              ...q,
              options: q.options.map(({ id, label, value }) => ({
                id,
                label,
                value,
              })),
            }))
          : catalog.questions,
      };
    });
  }

  private validate(
    catalog: Move,
    answers: unknown,
    complete: boolean,
  ): Answers {
    if ('draft' in catalog)
      return validateCustomAnswers(catalog.questions, answers, complete);
    if (!answers || Array.isArray(answers) || typeof answers !== 'object')
      throw new BadRequestException('Respuestas inválidas.');
    const values = Object.entries(answers);
    for (const [id, value] of values) {
      const q = catalog.legacy.questions.get(id);
      if (
        String(q?.id) !== id ||
        typeof value !== 'string' ||
        !q?.opciones.includes(value)
      ) {
        throw new BadRequestException(
          'Respuesta incompatible con el catálogo.',
        );
      }
    }
    if (complete && values.length !== catalog.questions.length)
      throw new BadRequestException('Faltan preguntas obligatorias.');
    return Object.fromEntries(values);
  }

  private fingerprint(data: unknown) {
    return createHash('sha256').update(JSON.stringify(data)).digest('hex');
  }

  save(id: string, student: User, change: Change) {
    if (
      Object.keys(change.cambios).length > 100 ||
      Buffer.byteLength(JSON.stringify(change)) > 80 * 1024
    ) {
      throw new BadRequestException('Lote demasiado grande.');
    }
    return this.withAttempt(id, student, async (manager, attempt) => {
      if (await manager.existsBy(Resultado, { attemptId: id }))
        throw new ConflictException('La evaluación ya está finalizada.');
      await this.ensureTime(manager, attempt);
      const saved = await this.slice(manager, id);
      const hash = this.fingerprint([
        change.revision,
        change.ultimaPregunta,
        Object.entries(change.cambios).sort(([a], [b]) =>
          a < b ? -1 : a > b ? 1 : 0,
        ),
      ]);
      if (
        saved.operacionId === change.operacionId &&
        saved.huellaOperacion === hash
      ) {
        return {
          revision: saved.revision,
          actualizadoEn: saved.actualizadoEn,
          respondidas: Object.keys(saved.respuestas).length,
        };
      }
      if (
        saved.revision !== change.revision ||
        saved.operacionId === change.operacionId
      ) {
        throw new ConflictException(
          'El progreso cambió en otro dispositivo. Recupera el último avance.',
        );
      }
      const catalog = await this.catalog(manager, attempt);
      const ids = new Set(catalog.questions.map((q) => String(q.id)));
      if (!ids.has(change.ultimaPregunta))
        throw new BadRequestException('Pregunta actual inválida.');
      const next = { ...saved.respuestas };
      for (const [key, value] of Object.entries(change.cambios)) {
        if (!ids.has(key))
          throw new BadRequestException('Pregunta desconocida.');
        if (value === null) delete next[key];
        else next[key] = value as string | string[];
      }
      const answers = this.validate(catalog, next, false);
      const updated = await manager.query<
        { revision: number; actualizadoEn: Date }[]
      >(
        `
        INSERT INTO evaluation_attempt_progress ("attemptId",respuestas,"ultimaPregunta",revision,"operacionId","huellaOperacion")
        VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT ("attemptId") DO UPDATE SET respuestas=excluded.respuestas,"ultimaPregunta"=excluded."ultimaPregunta",
          revision=excluded.revision,"operacionId"=excluded."operacionId","huellaOperacion"=excluded."huellaOperacion","actualizadoEn"=clock_timestamp()
        RETURNING revision,"actualizadoEn"
      `,
        [
          id,
          JSON.stringify(answers),
          change.ultimaPregunta,
          saved.revision + 1,
          change.operacionId,
          hash,
        ],
      );
      return { ...updated[0], respondidas: Object.keys(answers).length };
    });
  }

  finish(
    id: string,
    student: User,
    revision: number | null,
    submitted?: unknown,
  ) {
    return this.withAttempt(
      id,
      student,
      async (manager, attempt) => {
        const saved = await this.slice(manager, id);
        if (revision !== null && saved.revision !== revision)
          throw new ConflictException('El progreso cambió antes de finalizar.');
        const previous = await manager.findOneBy(Resultado, { attemptId: id });
        if (!previous) await this.ensureTime(manager, attempt);
        const catalog = await this.catalog(manager, attempt);
        if (
          !previous &&
          submitted !== undefined &&
          (saved.revision > 0 || 'draft' in catalog)
        ) {
          throw new ConflictException(
            'Finaliza utilizando la revisión guardada del intento.',
          );
        }
        const answers = this.validate(
          catalog,
          submitted ?? saved.respuestas,
          true,
        );
        if (previous) {
          if (
            this.fingerprint(Object.entries(previous.respuestas).sort()) !==
            this.fingerprint(Object.entries(answers).sort())
          ) {
            throw new ConflictException(
              'El intento ya tiene un resultado con respuestas diferentes',
            );
          }
          return { id: previous.id, finalizadoEn: previous.fechaFinalizacion };
        }
        const isCustom = 'draft' in catalog;
        const profile = isCustom
          ? null
          : this.engine(() =>
              calculateResult(catalog.legacy, attempt.versionCatalogo, answers),
            );
        const result = await manager.save(
          manager.create(Resultado, {
            attemptId: id,
            estudiante: student.nombre,
            testId: attempt.testId,
            testNombre: attempt.testNombre,
            respuestas: answers,
            perfilVocacional: profile,
            tipo: isCustom ? CUSTOM : catalog.legacy.type,
            resumenPersonalizado: isCustom
              ? customScore(catalog.draft, answers)
              : null,
          }),
        );
        return { id: result.id, finalizadoEn: result.fechaFinalizacion };
      },
      true,
    );
  }

  private engine<T>(work: () => T): T {
    try {
      return work();
    } catch (error) {
      if (error instanceof EvaluationError) {
        if (error.kind === 'answers')
          throw new BadRequestException(error.message);
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  authorize(
    studentId: number,
    testId: number,
    adminId: number,
    motivo: string,
  ) {
    return this.db.transaction(async (manager) => {
      await this.lock(manager, studentId, testId);
      const student = await manager.findOneBy(User, {
        id: studentId,
        rol: 'student',
      });
      if (!student) throw new NotFoundException('Estudiante no encontrado.');
      await this.tests.assertStudentAccess(testId, student, manager);
      const p = await this.participation(manager, studentId, testId);
      if (p.conflicto || !p.attemptId)
        throw new ConflictException(
          'Se requiere un intento vigente finalizado o agotado.',
        );
      if (await this.pendingRetry(manager, studentId, testId))
        throw new ConflictException('Ya existe una autorización sin consumir.');
      const attempt = await manager.findOneByOrFail(EvaluationAttempt, {
        id: p.attemptId,
      });
      const [{ terminal }] = await manager.query<{ terminal: boolean }[]>(
        `
        SELECT EXISTS(SELECT 1 FROM resultados WHERE "attemptId"=$1)
          OR COALESCE($2::timestamptz <= clock_timestamp(),false) AS terminal
      `,
        [attempt.id, attempt.venceEn],
      );
      if (!terminal)
        throw new ConflictException('El intento vigente aún está abierto.');
      const id = randomUUID();
      await manager.query(
        `
        INSERT INTO evaluation_retry_authorizations (id,"studentId","testId","adminId",motivo) VALUES ($1,$2,$3,$4,$5)
      `,
        [id, studentId, testId, adminId, motivo],
      );
      return { id };
    });
  }

  resolve(studentId: number, testId: number, chosenId: string) {
    return this.db.transaction(async (manager) => {
      await this.lock(manager, studentId, testId);
      const p = await this.participation(manager, studentId, testId);
      if (
        !p.conflicto ||
        !(await manager.existsBy(EvaluationAttempt, {
          id: chosenId,
          studentId,
          testId,
        }))
      ) {
        throw new ConflictException(
          'El intento no resuelve un conflicto de esta participación.',
        );
      }
      await manager.query(
        `
        UPDATE evaluation_participations SET "attemptId"=$3,conflicto=false WHERE "studentId"=$1 AND "testId"=$2
      `,
        [studentId, testId, chosenId],
      );
      return { id: chosenId };
    });
  }

  history(studentId: number, testId: number) {
    return this.db.query(
      `
      SELECT a.id,a."versionPublicada",a."iniciadoEn",a."venceEn",r."fechaFinalizacion",r.id AS "resultadoId",
        retry."autorizadoEn",retry."adminId",retry.motivo
      FROM evaluation_attempts a LEFT JOIN resultados r ON r."attemptId"=a.id
      LEFT JOIN evaluation_retry_authorizations retry ON retry."consumidoPor"=a.id
      WHERE a."studentId"=$1 AND a."testId"=$2
      ORDER BY a."iniciadoEn" DESC,a.id DESC LIMIT 100
    `,
      [studentId, testId],
    );
  }

  async tracking(query: {
    estudianteId?: number;
    grupoId?: number;
    testId?: number;
    estado?: string;
    desde?: string;
    hasta?: string;
    page?: number;
  }) {
    const limit = 25;
    const page = query.page ?? 1;
    const [response] = await this.db.query<
      {
        data: Array<{ estado: string; respondidas: number; total: number }>;
        totales: Record<string, number>;
      }[]
    >(
      `
      WITH assigned AS (
        SELECT u.id AS "studentId", ta."testId" FROM test_assignments ta JOIN users u ON u.id=ta."estudianteId" WHERE u.rol='student'
        UNION
        SELECT u.id,ta."testId" FROM test_assignments ta JOIN users u ON u."grupoId"=ta."grupoId" WHERE u.rol='student'
      ), records AS (
        SELECT s.*, u.nombre AS estudiante, u."grupoId", g.nombre AS grupo, t.nombre AS cuestionario,
          ${stateSql} AS estado,${progressFields},
          (SELECT count(*)::int FROM evaluation_attempts h WHERE h."studentId"=s."studentId" AND h."testId"=s."testId") AS intentos
        FROM assigned s JOIN users u ON u.id=s."studentId" JOIN tests t ON t.id=s."testId"
        LEFT JOIN grupos g ON g.id=u."grupoId"
        ${stateJoins}
        WHERE ($1::int IS NULL OR u.id=$1) AND ($2::int IS NULL OR u."grupoId"=$2)
          AND ($3::int IS NULL OR t.id=$3)
          AND ($5::date IS NULL OR COALESCE(r."fechaFinalizacion",pr."actualizadoEn",a."iniciadoEn") >= $5::date)
          AND ($6::date IS NULL OR COALESCE(r."fechaFinalizacion",pr."actualizadoEn",a."iniciadoEn") < ($6::date + 1))
      ), paged AS (
        SELECT * FROM records WHERE ($4::text IS NULL OR estado=$4) ORDER BY "studentId","testId" LIMIT $7 OFFSET $8
      )
      SELECT COALESCE((SELECT json_agg(paged ORDER BY "studentId","testId") FROM paged),'[]') AS data,
        (SELECT json_build_object('estudiantes',count(DISTINCT "studentId"),'evaluaciones',count(*),
          'pendiente',count(*) FILTER (WHERE estado='pendiente'),
          'en_progreso',count(*) FILTER (WHERE estado='en_progreso'),
          'finalizado',count(*) FILTER (WHERE estado='finalizado'),
          'agotado',count(*) FILTER (WHERE estado='agotado'),
          'conflicto',count(*) FILTER (WHERE estado='conflicto'),
          'filtradas',count(*) FILTER (WHERE $4::text IS NULL OR estado=$4)) FROM records) AS totales
    `,
      [
        query.estudianteId ?? null,
        query.grupoId ?? null,
        query.testId ?? null,
        query.estado ?? null,
        query.desde ?? null,
        query.hasta ?? null,
        limit,
        (page - 1) * limit,
      ],
    );
    return { ...response, data: response.data.map(completion), page, limit };
  }
}
