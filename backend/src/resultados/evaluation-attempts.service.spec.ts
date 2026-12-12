import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import type { User } from '../auth/entities/user.entity';
import { TestsService } from '../tests/tests.service';
import ghq from './data/ghq28_questions.json';
import { EvaluationAttempt } from './entities/evaluation-attempt.entity';
import { EvaluationCatalog } from './entities/evaluation-catalog.entity';
import { Resultado } from './entities/resultado.entity';
import {
  EvaluationAttemptsService,
  sameSubmission,
} from './evaluation-attempts.service';
import { prepareCatalog } from './evaluation-engine';

describe('sameSubmission', () => {
  const stored = { '12': 'Sí', '30': 'No' };

  it('recognizes identical answers independent of their order', () => {
    expect(sameSubmission(stored, { '30': 'No', '12': 'Sí' })).toBe(true);
  });

  it.each([
    { '12': 'No', '30': 'No' },
    { '12': 'Sí', '31': 'No' },
    { '12': 'Sí' },
    { ...stored, '31': 'No' },
    { ...stored, '30': null },
  ])(
    'rejects a changed, missing, additional or invalid answer',
    (submitted) => {
      expect(sameSubmission(stored, submitted)).toBe(false);
    },
  );
});

describe('EvaluationAttemptsService', () => {
  const questions = ghq.map((item) => ({
    ...item,
    testId: 2,
    orden: item.id,
  }));
  const versionCatalogo = prepareCatalog(2, 'GHQ28', questions).version;
  const test = {
    id: 2,
    nombre: 'GHQ sintético',
    tipo: 'GHQ28',
    versionPublicada: 3,
  };
  const student: User = {
    id: 7,
    nombre: 'Estudiante sintético',
    email: 'estudiante@example.test',
    password: 'fixture',
    fechaCreacion: new Date(0),
    rol: 'student',
    grupoId: null,
  };
  const attempt = {
    id: 'd376829f-6114-4060-af4a-480fb8b3dd44',
    studentId: student.id,
    testId: test.id,
    testNombre: test.nombre,
    iniciadoEn: new Date(0),
    versionCatalogo,
    versionPublicada: 3,
  };
  const answers: Record<string, string> = Object.fromEntries(
    questions.map(({ id, opciones }) => [id, opciones[0]]),
  );
  const insert = {
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    orIgnore: jest.fn().mockReturnThis(),
    execute: jest.fn(),
  };
  const manager = {
    query: jest.fn().mockResolvedValue([{ present: false }]),
    findBy: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    findOneByOrFail: jest.fn(),
    createQueryBuilder: jest.fn(() => insert),
    create: jest.fn((_entity: unknown, data: unknown) => data),
    save: jest.fn(),
  };
  type Work = (db: typeof manager) => Promise<unknown>;
  const database = {
    manager,
    transaction: jest.fn((mode: Work | string, work?: Work) => {
      if (typeof mode === 'function') return mode(manager);
      if (!work) throw new Error('Falta la función de la transacción');
      return work(manager);
    }),
  };
  const tests = { assertStudentAccess: jest.fn() };
  let service: EvaluationAttemptsService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        EvaluationAttemptsService,
        { provide: DataSource, useValue: database },
        { provide: TestsService, useValue: tests },
      ],
    }).compile();
    service = module.get(EvaluationAttemptsService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    tests.assertStudentAccess.mockResolvedValue(test);
    manager.findBy.mockResolvedValue(questions);
  });

  it.each([
    { versionCatalogo: 'catalogo-anterior', versionPublicada: 3 },
    { versionCatalogo, versionPublicada: 4 },
  ])(
    'rejects a stale catalog or publication before storing any snapshot',
    async (input) => {
      await expect(
        service.start({ testId: 2, ...input }, student),
      ).rejects.toMatchObject({ status: 409 });
      expect(manager.createQueryBuilder).not.toHaveBeenCalled();
      expect(manager.save).not.toHaveBeenCalled();
    },
  );

  it('rejects an incomplete instrument as a conflict', async () => {
    manager.findBy.mockResolvedValueOnce(questions.slice(1));
    await expect(
      service.start({ testId: 2, versionCatalogo }, student),
    ).rejects.toMatchObject({ status: 409 });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('persists a snapshot and associates the attempt with the authenticated student', async () => {
    manager.save.mockResolvedValueOnce(attempt);
    await expect(
      service.start({ testId: 2, versionCatalogo }, student),
    ).resolves.toMatchObject({
      testId: 2,
      versionCatalogo,
      versionPublicada: 3,
      estado: 'abierto',
      resultadoId: null,
    });
    expect(insert.into).toHaveBeenCalledWith(EvaluationCatalog);
    expect(insert.values).toHaveBeenCalledWith({
      version: versionCatalogo,
      testId: 2,
      instrumento: 'GHQ28',
      preguntas: questions,
    });
    expect(insert.execute).toHaveBeenCalledTimes(1);
    expect(manager.create).toHaveBeenCalledWith(
      EvaluationAttempt,
      expect.objectContaining({
        studentId: student.id,
        testId: 2,
        versionCatalogo,
      }),
    );
  });

  it('scopes receipt lookup to the authenticated student and returns only completion metadata', async () => {
    manager.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(attempt);
    manager.findOne.mockResolvedValueOnce({
      id: 9,
      fechaFinalizacion: new Date(1),
    });
    await expect(service.find(attempt.id, student)).rejects.toMatchObject({
      status: 404,
    });
    expect(manager.findOne).not.toHaveBeenCalled();
    await expect(service.find(attempt.id, student)).resolves.toMatchObject({
      estado: 'completado',
      resultadoId: 9,
      finalizadoEn: new Date(1),
    });
    expect(manager.findOneBy).toHaveBeenCalledWith(EvaluationAttempt, {
      id: attempt.id,
      studentId: student.id,
    });
  });

  it('locks the owned attempt and returns the same receipt for an identical retry', async () => {
    manager.findOne
      .mockResolvedValueOnce(attempt)
      .mockResolvedValueOnce({ id: 9, respuestas: answers });
    await expect(
      service.submit({ attemptId: attempt.id, respuestas: answers }, student),
    ).resolves.toEqual({ id: 9 });
    expect(manager.findOne).toHaveBeenCalledWith(EvaluationAttempt, {
      where: { id: attempt.id, studentId: student.id },
    });
    expect(manager.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock($1,$2)',
      [student.id, test.id],
    );
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rejects a changed retry instead of rewriting a completed result', async () => {
    manager.findOne
      .mockResolvedValueOnce(attempt)
      .mockResolvedValueOnce({ id: 9, respuestas: answers });
    await expect(
      service.submit({ attemptId: attempt.id, respuestas: {} }, student),
    ).rejects.toMatchObject({ status: 409 });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rejects malformed answers for an open attempt without storing a result', async () => {
    manager.findOne.mockResolvedValueOnce(attempt).mockResolvedValueOnce(null);
    manager.findOneByOrFail.mockResolvedValueOnce({
      instrumento: 'GHQ28',
      preguntas: questions,
    });
    await expect(
      service.submit({ attemptId: attempt.id, respuestas: {} }, student),
    ).rejects.toMatchObject({ status: 400 });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('scores GHQ from its snapshot and stores the authenticated student identity', async () => {
    manager.findOne.mockResolvedValueOnce(attempt).mockResolvedValueOnce(null);
    manager.findOneByOrFail.mockResolvedValueOnce({
      instrumento: 'GHQ28',
      preguntas: questions,
    });
    manager.save.mockResolvedValueOnce({ id: 9 });
    await expect(
      service.submit({ attemptId: attempt.id, respuestas: answers }, student),
    ).resolves.toEqual({ id: 9 });
    expect(manager.findOneByOrFail).toHaveBeenCalledWith(EvaluationCatalog, {
      version: versionCatalogo,
      testId: test.id,
    });
    expect(manager.create).toHaveBeenCalledWith(
      Resultado,
      expect.objectContaining({
        estudiante: student.nombre,
        attemptId: attempt.id,
        tipo: 'GHQ28',
        perfilVocacional: {
          total: 0,
          psicosomaticos: 0,
          ansiedad: 0,
          disfuncionSocial: 0,
          depresion: 0,
        },
      }),
    );
  });
});
