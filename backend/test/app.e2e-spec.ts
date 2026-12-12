import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hash } from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import type { Repository } from 'typeorm';
import { User } from '../src/auth/entities/user.entity';
import { JWT_SCOPE } from '../src/auth/auth.config';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { Pregunta } from '../src/preguntas/entities/pregunta.entity';
import { Grupo } from '../src/grupos/entities/grupo.entity';
import { TestAssignment } from '../src/grupos/entities/test-assignment.entity';
import { databaseOptions } from '../src/database/database-options';
import { Baseline1760000000000 } from '../src/database/migrations/1760000000000-baseline';
import { EvaluationAttempt } from '../src/resultados/entities/evaluation-attempt.entity';
import { EvaluationCatalog } from '../src/resultados/entities/evaluation-catalog.entity';
import type { DraftContentDto } from '../src/tests/dto/questionnaire-draft.dto';
import { Resultado } from '../src/resultados/entities/resultado.entity';

type EditionBody = {
  current: DraftContentDto;
  draft: { revision: string; contenido: DraftContentDto };
  issues: string[];
  test: {
    versionPublicada: number | null;
    nombre: string;
    instrucciones: string;
  };
  history: Array<{
    numero: number;
    responsable: string;
    publicadoEn: string | null;
  }>;
};

const run = promisify(execFile);
const postgresImage =
  'postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7';

describe('AppController (e2e)', () => {
  const container = 'tesis-e2e-' + randomBytes(8).toString('hex');
  const database = 'tesis_e2e';
  const credentials = {
    email: 'integracion@example.test',
    password: randomBytes(16).toString('hex'),
  };
  const admin = {
    email: 'admin-integracion@example.test',
    password: randomBytes(24).toString('hex'),
  };
  let app: INestApplication<Server> | undefined;
  let moduleFixture: TestingModule | undefined;
  let server: Server;
  let jwt: JwtService;
  let source: DataSource;
  let legacyId: number;
  const bearer = { type: 'bearer' } as const;
  let containerStarted = false;
  let user: User;

  beforeAll(async () => {
    const dbPassword = randomBytes(32).toString('hex');

    // Use a disposable PostgreSQL instance with a unique container and port.
    await run(
      'docker',
      [
        'run',
        '--detach',
        '--rm',
        '--name',
        container,
        '--publish',
        '127.0.0.1::5432',
        '--env',
        'POSTGRES_PASSWORD',
        '--env',
        'POSTGRES_USER=' + database,
        '--env',
        'POSTGRES_DB=' + database,
        postgresImage,
      ],
      {
        env: { ...process.env, POSTGRES_PASSWORD: dbPassword },
        timeout: 120_000,
      },
    );
    containerStarted = true;

    for (let attempt = 1; ; attempt++) {
      try {
        await run(
          'docker',
          [
            'exec',
            container,
            'pg_isready',
            '-h',
            '127.0.0.1',
            '-U',
            database,
            '-d',
            database,
          ],
          { timeout: 2_000 },
        );
        break;
      } catch (error) {
        if (attempt === 30) throw error;
        await delay(1_000);
      }
    }

    const { stdout } = await run('docker', ['port', container, '5432/tcp']);
    const port = /^127\.0\.0\.1:(\d+)$/.exec(stdout.trim())?.[1];
    if (!port) throw new Error('No loopback port for the test database');

    // AppModule reads the database options at import time.
    jest.replaceProperty(process, 'env', {
      ...process.env,
      DB_HOST: '127.0.0.1',
      DB_PORT: port,
      DB_USER: database,
      DB_PASSWORD: dbPassword,
      DB_NAME: database,
      INITIAL_ADMIN_EMAIL: admin.email,
      INITIAL_ADMIN_PASSWORD: admin.password,
      JWT_EXPIRES_IN: '1h',
      JWT_SECRET: randomBytes(32).toString('hex'),
    });

    const migrationSource = new DataSource(databaseOptions());
    await migrationSource.initialize();
    try {
      // Reproduce a deployment previously managed by synchronize, without migration history.
      const runner = migrationSource.createQueryRunner();
      try {
        await new Baseline1760000000000().up(runner);
        const inserted = (await runner.query(
          `INSERT INTO resultados (estudiante, "testId", "testNombre", respuestas, "perfilVocacional")
           VALUES ('Nombre histórico sintético', 9000, 'Histórico', '{"1":"No"}', '{"total":1}')
           RETURNING id`,
        )) as Array<{ id: number }>;
        legacyId = inserted[0].id;
      } finally {
        await runner.release();
      }
      expect(await migrationSource.runMigrations()).toHaveLength(5);
      expect(await migrationSource.runMigrations()).toHaveLength(0);
    } finally {
      await migrationSource.destroy();
    }

    const { AppModule } =
      jest.requireActual<typeof import('../src/app.module')>(
        '../src/app.module',
      );
    moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<INestApplication<Server>>();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    server = app.getHttpServer();
    jwt = app.get(JwtService);
    source = app.get(DataSource);

    const users = app.get<Repository<User>>(getRepositoryToken(User));
    user = await users.save(
      users.create({
        email: credentials.email,
        nombre: 'Usuario de integración',
        password: await hash(credentials.password, 10),
        rol: 'student',
      }),
    );
  }, 210_000);

  afterAll(async () => {
    try {
      if (app) await app.close();
      else await moduleFixture?.close();
    } finally {
      jest.restoreAllMocks();
      if (containerStarted) {
        await run('docker', ['stop', '--time', '2', container], {
          timeout: 10_000,
        });
      }
    }
  }, 15_000);

  it('rejects a request without authentication', async () => {
    await request(server).get('/api').expect(401);
  });

  it('rejects a JWT signed with an invalid key', async () => {
    const token = new JwtService({
      secret: randomBytes(32).toString('hex'),
    }).sign({ sub: user.id }, { ...JWT_SCOPE, expiresIn: 3600 });

    await request(server)
      .get('/api')
      .set('Authorization', 'Bearer ' + token)
      .expect(401);
  });

  it('signs in and accepts the issued JWT on the protected route', async () => {
    const login = await request(server)
      .post('/api/auth/login')
      .send(credentials)
      .expect(201);
    const body: { token: string; usuario: { id: number; email: string } } =
      login.body as { token: string; usuario: { id: number; email: string } };

    expect(body.usuario).toMatchObject({ id: user.id, email: user.email });
    expect(body.token).toEqual(expect.any(String));
    await request(server)
      .get('/api')
      .set('Authorization', 'Bearer ' + body.token)
      .expect(200)
      .expect('Hello World!');
  });

  async function login(account = credentials): Promise<string> {
    const response = await request(server)
      .post('/api/auth/login')
      .send(account)
      .expect(201);
    return (response.body as { token: string }).token;
  }

  it('paginates the administrative directory with literal search and group filters', async () => {
    const adminToken = await login(admin);
    const studentToken = await login();
    const page = '/api/auth/students/page';
    await request(server).get(page).expect(401);
    await request(server).get(page).auth(studentToken, bearer).expect(403);
    await request(server)
      .get(page)
      .auth(adminToken, bearer)
      .query({ limit: 101 })
      .expect(400);
    const rows = await source.query<Array<{ id: number }>>(`
      INSERT INTO users (nombre,email,password,rol,"grupoId")
      VALUES
        ('Caso literal %', 'f6-pagina-1@example.test', 'sintético no utilizable', 'student', NULL),
        ('Caso literal %', 'f6-pagina-2@example.test', 'sintético no utilizable', 'student', NULL),
        ('Caso literal X', 'f6-pagina-3@example.test', 'sintético no utilizable', 'student', NULL),
        ('Caso literal %', 'f6-pagina-4@example.test', 'sintético no utilizable', 'student', (SELECT min(id) FROM grupos))
      RETURNING id
    `);
    try {
      const first = await request(server)
        .get(page)
        .auth(adminToken, bearer)
        .query({ limit: 1, group: 'none', search: 'CASO LITERAL %' })
        .expect(200);
      expect(first.body).toEqual({
        data: [
          {
            id: rows[0].id,
            nombre: 'Caso literal %',
            email: 'f6-pagina-1@example.test',
            grupoId: null,
          },
        ],
        page: 1,
        limit: 1,
        total: 2,
        totalPages: 2,
      });
      const last = await request(server)
        .get(page)
        .auth(adminToken, bearer)
        .query({ page: 9, limit: 1, group: 'none', search: 'caso literal %' })
        .expect(200);
      expect(last.body).toEqual({
        data: [
          {
            id: rows[1].id,
            nombre: 'Caso literal %',
            email: 'f6-pagina-2@example.test',
            grupoId: null,
          },
        ],
        page: 2,
        limit: 1,
        total: 2,
        totalPages: 2,
      });
    } finally {
      await source.query('DELETE FROM users WHERE id = ANY($1::int[])', [
        rows.map(({ id }) => id),
      ]);
    }
  });

  it('rejects invalid results pagination and invalid date filters', async () => {
    const token = await login(admin);
    const list = () =>
      request(server).get('/api/resultados').auth(token, bearer);
    await list().query({ page: 0 }).expect(400);
    await list().query({ limit: 101 }).expect(400);
    await list().query({ fechaInicio: '2026-02-30' }).expect(400);
  });

  it('pages group and direct assignments without exposing student attributes', async () => {
    const token = await login(admin);
    const studentToken = await login();
    const [test, otherTest] = await source.query<Array<{ id: number }>>(
      'SELECT id FROM tests ORDER BY id LIMIT 2',
    );
    const [{ id: group, nombre: groupName }] = await source.query<
      Array<{ id: number; nombre: string }>
    >('SELECT id, nombre FROM grupos ORDER BY id LIMIT 1');
    const students = await source.query<Array<{ id: number }>>(`
      INSERT INTO users (nombre,email,password,rol)
      VALUES ('Filtro literal %', 'f6-asignado-1@example.test', 'sintético', 'student'),
             ('Filtro literal X', 'f6-asignado-2@example.test', 'sintético', 'student')
      RETURNING id
    `);
    try {
      const [first, second, groupRow, other] = await source.query<
        Array<{ id: number }>
      >(
        `INSERT INTO test_assignments ("testId","estudianteId","grupoId")
        VALUES ($1,$2,NULL), ($1,$3,NULL), ($1,NULL,$4), ($5,$2,NULL) RETURNING id`,
        [test.id, students[0].id, students[1].id, group, otherTest.id],
      );
      const path = `/api/grupos/assignments/${test.id}`;
      const list = () => request(server).get(path).auth(token, bearer);
      await request(server).get(path).expect(401);
      await request(server).get(path).auth(studentToken, bearer).expect(403);
      await list().query({ limit: 101 }).expect(400);
      await list().query({ after: -1 }).expect(400);
      await list().query({ kind: 'otro' }).expect(400);
      await list()
        .query({ search: 'x'.repeat(151) })
        .expect(400);
      const start = await list()
        .query({ kind: 'estudiante', limit: 1 })
        .expect(200);
      expect(start.body).toEqual({
        data: [
          {
            id: students[0].id,
            nombre: 'Filtro literal %',
            assignmentId: first.id,
          },
        ],
        total: 2,
        next: first.id,
        limit: 1,
      });
      const next = await list()
        .query({ kind: 'estudiante', limit: 1, after: first.id })
        .expect(200);
      expect(next.body).toEqual({
        data: [
          {
            id: students[1].id,
            nombre: 'Filtro literal X',
            assignmentId: second.id,
          },
        ],
        total: 2,
        next: null,
        limit: 1,
      });
      const empty = await list().query({ after: second.id }).expect(200);
      expect(empty.body).toEqual({ data: [], total: 2, next: null, limit: 20 });
      const filtered = await list()
        .query({ search: 'FILTRO LITERAL %' })
        .expect(200);
      expect(filtered.body).toEqual({
        ...start.body,
        limit: 20,
        total: 1,
        next: null,
      });
      const forStudent = await list()
        .query({ recipientId: students[1].id })
        .expect(200);
      expect(forStudent.body).toEqual({ ...next.body, limit: 20, total: 1 });
      const forGroup = await list()
        .query({ kind: 'grupo', recipientId: group })
        .expect(200);
      expect(forGroup.body).toEqual({
        data: [{ id: group, nombre: groupName, assignmentId: groupRow.id }],
        total: 1,
        next: null,
        limit: 20,
      });
      const different = await request(server)
        .get(`/api/grupos/assignments/${otherTest.id}`)
        .auth(token, bearer)
        .expect(200);
      expect(different.body).toEqual({
        data: [
          {
            id: students[0].id,
            nombre: 'Filtro literal %',
            assignmentId: other.id,
          },
        ],
        total: 1,
        next: null,
        limit: 20,
      });
    } finally {
      await source.query(
        'DELETE FROM test_assignments WHERE "estudianteId" = ANY($1::int[]) OR ("testId" = $2 AND "grupoId" = $3)',
        [students.map(({ id }) => id), test.id, group],
      );
      await source.query('DELETE FROM users WHERE id = ANY($1::int[])', [
        students.map(({ id }) => id),
      ]);
    }
  });

  it('breaks ties in unfiltered results by id without returning raw responses', async () => {
    const token = await login(admin);
    const rows = await source.query<Array<{ id: number }>>(`
      INSERT INTO resultados (estudiante,"testId","testNombre",respuestas,tipo,"fechaFinalizacion")
      VALUES ('Cronología sintética', 9001, 'Fixture', '{}', 'GHQ28', '2099-01-01'),
             ('Cronología sintética', 9002, 'Fixture', '{}', 'CHASIDE', '2099-01-01') RETURNING id
    `);
    try {
      const list = (page: number) =>
        request(server)
          .get('/api/resultados')
          .auth(token, bearer)
          .query({ page, limit: 1 })
          .expect(200);
      const [first, second] = await Promise.all([list(1), list(2)]);
      const pageOne = first.body as {
        data: Array<Record<string, unknown>>;
        total: number;
      };
      const pageTwo = second.body as typeof pageOne;
      expect(pageOne.data).toHaveLength(1);
      expect(pageOne.data[0]).toMatchObject({
        id: rows[1].id,
        versionPublicada: null,
      });
      expect(pageOne.data[0]).not.toHaveProperty('respuestas');
      expect(pageTwo.data[0]).toMatchObject({ id: rows[0].id });
      const out = await list(pageOne.total + 1);
      expect(out.body).toMatchObject({ data: [], total: pageOne.total });
    } finally {
      await source.query('DELETE FROM resultados WHERE id = ANY($1::int[])', [
        rows.map(({ id }) => id),
      ]);
    }
  });

  it('rejects incorrect credentials', async () => {
    await request(server)
      .post('/api/auth/login')
      .send({ ...credentials, password: randomBytes(24).toString('hex') })
      .expect(401);
  });

  it('rejects expired, legacy and incomplete tokens signed with the current key', async () => {
    const signer = new JwtService({ secret: process.env.JWT_SECRET });
    const tokens = [
      jwt.sign({ sub: user.id }, { expiresIn: -60 }),
      signer.sign({ sub: user.id }, { expiresIn: 3600 }),
      jwt.sign({ sub: -1 }),
      signer.sign({ sub: user.id }, JWT_SCOPE),
    ];
    for (const token of tokens) {
      await request(server)
        .get('/api/auth/me')
        .auth(token, { type: 'bearer' })
        .expect(401);
    }
  });

  it('allows the initial administrator to manage questionnaires', async () => {
    const token = await login(admin);
    const response = await request(server)
      .get('/api/auth/me')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(response.body).toMatchObject({ email: admin.email, rol: 'admin' });
    expect(response.body).not.toHaveProperty('password');
    const tests = await request(server)
      .get('/api/tests')
      .auth(token, { type: 'bearer' })
      .expect(200);
    const [test] = tests.body as Array<{ id: number; activo: boolean }>;
    await request(server)
      .post(`/api/tests/${test.id}/edicion/borrador`)
      .auth(token, { type: 'bearer' })
      .expect(201);
    await request(server)
      .patch(`/api/tests/${test.id}`)
      .auth(token, { type: 'bearer' })
      .send({ activo: test.activo })
      .expect(409);
  });

  it('rejects administrative actions by students', async () => {
    const token = await login();
    const agent = request(server);
    await agent.post('/api/tests').auth(token, { type: 'bearer' }).expect(403);
    await agent
      .patch('/api/tests/1/toggle')
      .auth(token, { type: 'bearer' })
      .expect(403);
    await agent
      .delete('/api/tests/1')
      .auth(token, { type: 'bearer' })
      .expect(403);
    await agent
      .patch('/api/preguntas/1')
      .auth(token, { type: 'bearer' })
      .expect(403);
    await agent
      .post('/api/grupos/assignments')
      .auth(token, { type: 'bearer' })
      .expect(403);
    await agent
      .patch(`/api/auth/students/${user.id}/grupo`)
      .auth(token, { type: 'bearer' })
      .expect(403);
    await agent
      .get('/api/resultados')
      .auth(token, { type: 'bearer' })
      .expect(403);
  });

  it('protects administrative read views and preserves HTTP errors for invalid identifiers', async () => {
    const adminToken = await login(admin);
    const studentToken = await login();
    const api = request(server);

    for (const route of [
      '/api/auth/students/page',
      '/api/gestion/resumen',
      '/api/tests/1/edicion',
      '/api/grupos/assignments/1?kind=estudiante',
    ]) {
      await api.get(route).expect(401);
      await api.get(route).auth(studentToken, bearer).expect(403);
    }

    const invalid = await api
      .get('/api/grupos/assignments/2147483648')
      .auth(adminToken, bearer)
      .query({ kind: 'grupo' })
      .expect(400);
    expect(invalid.body).toMatchObject({
      statusCode: 400,
      message: ['Identificador de cuestionario inválido.'],
    });

    await api
      .get('/api/resultados/intentos/no-es-un-uuid')
      .auth(studentToken, bearer)
      .expect(400);
  });

  it('uses the current database role even with a signed administrative claim', async () => {
    const token = jwt.sign({ sub: user.id, rol: 'admin' });
    await request(server)
      .get('/api/tests')
      .auth(token, { type: 'bearer' })
      .expect(403);
  });

  it('rejects both known identities and client-controlled attributes at the old SSO endpoint', async () => {
    for (const email of [admin.email, user.email]) {
      const response = await request(server)
        .post('/api/auth/sso')
        .send({ email, rol: 'admin', grupoId: 1 })
        .expect(503);
      expect(response.body).not.toHaveProperty('token');
    }
  });

  it('requires authentication for tests, groups and psychological results', async () => {
    const agent = request(server);
    for (const path of [
      '/tests',
      '/tests/available',
      '/tests/1/preguntas',
      '/preguntas',
      '/grupos',
      '/resultados',
    ]) {
      await agent.get('/api' + path).expect(401);
    }
    await agent.post('/api/resultados').send({}).expect(401);
    await agent.post('/api/resultados/intentos').send({}).expect(401);
    await agent.get(`/api/resultados/intentos/${randomUUID()}`).expect(401);
  });

  it('rejects malformed credentials and client-supplied roles', async () => {
    await request(server)
      .post('/api/auth/login')
      .send({ ...credentials, email: 'invalid' })
      .expect(400);
    await request(server)
      .post('/api/auth/login')
      .send({ ...credentials, rol: 'admin' })
      .expect(400);
  });

  it('enforces assignment, rejects forged metadata and stores the authenticated student name', async () => {
    const studentToken = await login();
    const adminToken = await login(admin);
    const agent = request(server);
    const student = { type: 'bearer' } as const;
    await agent
      .get('/api/tests/available')
      .auth(studentToken, student)
      .expect(200, []);
    const available = await agent
      .get('/api/tests')
      .auth(adminToken, student)
      .expect(200);
    const [allowed, denied] = available.body as Array<{
      id: number;
      nombre: string;
      tipo: string;
    }>;
    await agent
      .post('/api/grupos/assignments')
      .auth(adminToken, student)
      .send({ testId: allowed.id, estudianteIds: [user.id] })
      .expect(201);

    const filtered = await agent
      .get('/api/tests/available?studentId=999999')
      .auth(studentToken, student)
      .expect(200);
    expect(filtered.body).toEqual([
      expect.objectContaining({ id: allowed.id }),
    ]);
    await agent
      .get(`/api/tests/${denied.id}`)
      .auth(studentToken, student)
      .expect(403);
    await agent
      .get(`/api/tests/${denied.id}/preguntas`)
      .auth(studentToken, student)
      .expect(403);
    await agent
      .post('/api/resultados/intentos')
      .auth(studentToken, student)
      .send({ testId: denied.id, versionCatalogo: 'a'.repeat(64) })
      .expect(403);

    const response = await agent
      .get(`/api/tests/${allowed.id}/preguntas`)
      .auth(studentToken, student)
      .expect(200);
    const questions = response.body as Pregunta[];
    const [question] = questions;
    const versionCatalogo = String(response.headers['x-catalog-version']);
    expect(versionCatalogo).toMatch(/^[a-f0-9]{64}$/);
    const attemptId = await startAttempt(
      allowed.id,
      versionCatalogo,
      studentToken,
    );
    const answers = {
      attemptId,
      respuestas: Object.fromEntries(questions.map((item) => [item.id, 'Sí'])),
    };
    await agent
      .post('/api/resultados')
      .auth(studentToken, student)
      .send({
        ...answers,
        respuestas: {
          ...answers.respuestas,
          [question.id]: 'opción inexistente',
        },
      })
      .expect(400);
    await agent
      .post('/api/resultados')
      .auth(studentToken, student)
      .send({
        ...answers,
        estudiante: 'Suplantado',
        tipo: 'GHQ28',
        puntuacionTotal: 28,
      })
      .expect(400);

    const saved = await agent
      .post('/api/resultados')
      .auth(studentToken, student)
      .send(answers)
      .expect(201);
    const savedBody = saved.body as { id: number };
    expect(Object.keys(savedBody)).toEqual(['id']);
    expect(typeof savedBody.id).toBe('number');
    const results = await agent
      .get('/api/resultados?tipo=CHASIDE')
      .auth(adminToken, student)
      .expect(200);
    expect(results.body).toMatchObject({
      data: [
        expect.objectContaining({
          estudiante: user.nombre,
          testNombre: allowed.nombre,
          tipo: 'CHASIDE',
          perfilVocacional: expect.arrayContaining([
            {
              letra: 'E',
              areaNombre: 'Ciencias Exactas y Agrarias',
              puntosInteres: 8,
              puntosAptitud: 22,
              puntuacionTotal: 30,
            },
          ]) as unknown,
        }),
      ],
    });
    await agent
      .delete(`/api/grupos/assignments/test/${allowed.id}`)
      .auth(adminToken, student)
      .expect(200);
  });

  it('scores a GHQ-28 from the presented snapshot and rejects invalid or inactive submissions', async () => {
    const studentToken = await login();
    const adminToken = await login(admin);
    const bearer = { type: 'bearer' } as const;
    const agent = request(server);
    const tests = await agent
      .get('/api/tests')
      .auth(adminToken, bearer)
      .expect(200);
    const list = tests.body as Array<{ id: number; tipo: string }>;
    const ghq = list.find((item) => item.tipo === 'GHQ28');
    const chaside = list.find((item) => item.tipo === 'CHASIDE');
    if (!ghq || !chaside) throw new Error('Expected both seeded instruments');
    const assign = (testId: number) =>
      agent
        .post('/api/grupos/assignments')
        .auth(adminToken, bearer)
        .send({ testId, estudianteIds: [user.id] })
        .expect(201);
    await assign(ghq.id);
    await assign(chaside.id);
    const before = await agent
      .get('/api/resultados')
      .auth(adminToken, bearer)
      .expect(200);
    const { total } = before.body as { total: number };
    const others = await agent
      .get(`/api/tests/${chaside.id}/preguntas`)
      .auth(studentToken, bearer)
      .expect(200);
    const [foreign] = others.body as Pregunta[];
    const snapshot = await agent
      .get(`/api/tests/${ghq.id}/preguntas`)
      .auth(studentToken, bearer)
      .expect(200);
    const questions = snapshot.body as Pregunta[];
    const [first] = questions;
    const versionCatalogo = String(snapshot.headers['x-catalog-version']);
    const attemptId = await startAttempt(ghq.id, versionCatalogo, studentToken);
    const payload = {
      attemptId,
      respuestas: Object.fromEntries(
        questions.map((question) => [question.id, question.opciones[3]]),
      ),
    };
    const submit = (body: object) =>
      agent.post('/api/resultados').auth(studentToken, bearer).send(body);
    await submit({ ...payload, respuestas: {} }).expect(400);
    await submit({
      ...payload,
      respuestas: { ...payload.respuestas, [foreign.id]: foreign.opciones[0] },
    }).expect(400);
    await submit({
      ...payload,
      respuestas: { ...payload.respuestas, [first.id]: 3 },
    }).expect(400);

    // Simulate visibility changes and catalog drift with isolated fixtures. The live
    // admin paths reject direct mutations of the instrument.
    await source.query('UPDATE tests SET activo=false WHERE id=$1', [ghq.id]);
    await agent
      .get(`/api/tests/${ghq.id}/preguntas`)
      .auth(studentToken, bearer)
      .expect(403);
    await submit(payload).expect(403);
    await source.query('UPDATE tests SET activo=true WHERE id=$1', [ghq.id]);
    await agent
      .patch(`/api/preguntas/${first.id}`)
      .auth(adminToken, bearer)
      .send({ texto: first.texto + ' (edición de prueba)' })
      .expect(409);
    await source.getRepository(Pregunta).update(first.id, {
      texto: first.texto + ' (edición de prueba)',
      opciones: [...first.opciones].reverse(),
    });
    await agent
      .post('/api/resultados/intentos')
      .auth(studentToken, bearer)
      .send({ testId: ghq.id, versionCatalogo })
      .expect(409);
    const historical = await source
      .getRepository(EvaluationCatalog)
      .findOneByOrFail({ version: versionCatalogo });
    expect(historical.preguntas[0]).toMatchObject({
      texto: first.texto,
      opciones: first.opciones,
    });
    const rejected = await agent
      .get('/api/resultados')
      .auth(adminToken, bearer)
      .expect(200);
    expect(rejected.body).toMatchObject({ total });

    const current = await agent
      .get(`/api/tests/${ghq.id}/preguntas`)
      .auth(studentToken, bearer)
      .expect(200);
    expect(String(current.headers['x-catalog-version'])).not.toBe(
      versionCatalogo,
    );
    const stored = await submit(payload).expect(201);
    expect(
      (
        await source
          .getRepository(Resultado)
          .findOneByOrFail({ id: (stored.body as { id: number }).id })
      ).respuestas,
    ).toEqual(payload.respuestas);
    const after = await agent
      .get('/api/resultados?tipo=GHQ28')
      .auth(adminToken, bearer)
      .expect(200);
    expect(after.body).toMatchObject({
      total: 1,
      data: [
        {
          tipo: 'GHQ28',
          perfilVocacional: {
            psicosomaticos: 7,
            ansiedad: 7,
            disfuncionSocial: 7,
            depresion: 7,
            total: 28,
          },
        },
      ],
    });
    await source
      .getRepository(Pregunta)
      .update(first.id, { texto: first.texto, opciones: first.opciones });
  });

  async function startAttempt(
    testId: number,
    versionCatalogo: string,
    token: string,
  ) {
    const response = await request(server)
      .post('/api/resultados/intentos')
      .auth(token, bearer)
      .send({ testId, versionCatalogo })
      .expect(201);
    const body = response.body as { id: string; iniciadoEn: string };
    expect(body.id).toMatch(/^[a-f0-9-]{36}$/);
    expect(Number.isFinite(Date.parse(body.iniciadoEn))).toBe(true);
    expect(response.body).toMatchObject({
      testId,
      versionCatalogo,
      estado: 'abierto',
      venceEn: null,
      resultadoId: null,
      finalizadoEn: null,
    });
    expect(response.body).not.toHaveProperty('studentId');
    expect(response.body).not.toHaveProperty('preguntas');
    return body.id;
  }

  async function chasideFixture(ownerToken: string) {
    const adminToken = await login(admin);
    const tests = await request(server)
      .get('/api/tests')
      .auth(adminToken, bearer)
      .expect(200);
    const chaside = (tests.body as Array<{ id: number; tipo: string }>).find(
      ({ tipo }) => tipo === 'CHASIDE',
    );
    if (!chaside) throw new Error('Expected a seeded CHASIDE questionnaire');
    await request(server)
      .post('/api/grupos/assignments')
      .auth(adminToken, bearer)
      .send({ testId: chaside.id, estudianteIds: [user.id] })
      .expect(201);
    const questions = await request(server)
      .get(`/api/tests/${chaside.id}/preguntas`)
      .auth(ownerToken, bearer)
      .expect(200);
    return {
      ...chaside,
      version: String(questions.headers['x-catalog-version']),
      answers: Object.fromEntries(
        (questions.body as Pregunta[]).map(({ id }) => [id, 'Sí']),
      ),
    };
  }

  it('issues unique attempts, reuses the snapshot and restricts access to the owner', async () => {
    const ownerToken = await login();
    const chaside = await chasideFixture(ownerToken);
    const firstId = await startAttempt(chaside.id, chaside.version, ownerToken);
    const secondId = await startAttempt(
      chaside.id,
      chaside.version,
      ownerToken,
    );
    expect(firstId).not.toBe(secondId);
    expect(
      await source
        .getRepository(EvaluationAttempt)
        .countBy({ studentId: user.id, versionCatalogo: chaside.version }),
    ).toBeGreaterThanOrEqual(2);
    expect(
      await source
        .getRepository(EvaluationCatalog)
        .countBy({ version: chaside.version }),
    ).toBe(1);

    const users = source.getRepository(User);
    const secondStudent = await users.save(
      users.create({
        email: 'segundo-estudiante@example.test',
        nombre: user.nombre,
        password: await hash(randomBytes(24).toString('hex'), 10),
        rol: 'student',
      }),
    );
    const otherToken = jwt.sign({ sub: secondStudent.id });
    await request(server)
      .get(`/api/resultados/intentos/${firstId}`)
      .auth(otherToken, bearer)
      .expect(404);
    await request(server)
      .post('/api/resultados')
      .auth(otherToken, bearer)
      .send({ attemptId: firstId, respuestas: chaside.answers })
      .expect(404);
    await request(server)
      .post('/api/resultados')
      .auth(ownerToken, bearer)
      .send({ attemptId: randomUUID(), respuestas: chaside.answers })
      .expect(404);
    await request(server)
      .post('/api/resultados/intentos')
      .auth(await login(admin), bearer)
      .send({ testId: chaside.id, versionCatalogo: chaside.version })
      .expect(403);
    await request(server)
      .post('/api/resultados/intentos')
      .auth(ownerToken, bearer)
      .send({
        testId: chaside.id,
        versionCatalogo: chaside.version,
        studentId: secondStudent.id,
      })
      .expect(400);
  });

  it('returns one receipt for concurrent identical submissions and rejects different retries', async () => {
    const token = await login();
    const chaside = await chasideFixture(token);
    const attemptId = await startAttempt(chaside.id, chaside.version, token);
    const send = (respuestas: Record<string, string>) =>
      request(server)
        .post('/api/resultados')
        .auth(token, bearer)
        .send({ attemptId, respuestas });
    const [first, second] = await Promise.all([
      send(chaside.answers).expect(201),
      send(chaside.answers).expect(201),
    ]);
    expect(first.body).toEqual(second.body);
    const { id } = first.body as { id: number };
    expect((await send(chaside.answers).expect(201)).body).toEqual({ id });
    const changed = {
      ...chaside.answers,
      [Object.keys(chaside.answers)[0]]: 'No',
    };
    await send(changed).expect(409);

    const status = await request(server)
      .get(`/api/resultados/intentos/${attemptId}`)
      .auth(token, bearer)
      .expect(200);
    expect(status.body).toMatchObject({
      estado: 'completado',
      resultadoId: id,
      versionCatalogo: chaside.version,
    });
    expect(status.body).not.toHaveProperty('respuestas');
    const receipt = status.body as { iniciadoEn: string; finalizadoEn: string };
    expect(Date.parse(receipt.finalizadoEn)).toBeGreaterThanOrEqual(
      Date.parse(receipt.iniciadoEn),
    );
    const results = source.getRepository(Resultado);
    expect(await results.countBy({ attemptId })).toBe(1);
    expect((await results.findOneByOrFail({ id })).respuestas).toEqual(
      chaside.answers,
    );
    await expect(
      source.query(
        `INSERT INTO resultados (estudiante, "testId", "testNombre", respuestas, "attemptId")
       VALUES ('Duplicado sintético', $1, 'Duplicado', '{}', $2)`,
        [chaside.id, attemptId],
      ),
    ).rejects.toMatchObject({
      driverError: { code: '23505', constraint: 'uq_resultado_attempt' },
    });
  });

  it('blocks an open attempt after assignment revocation and preserves a completed receipt', async () => {
    const token = await login();
    const adminToken = await login(admin);
    const chaside = await chasideFixture(token);
    const open = await startAttempt(chaside.id, chaside.version, token);
    const completed = await startAttempt(chaside.id, chaside.version, token);
    const submit = (attemptId: string) =>
      request(server)
        .post('/api/resultados')
        .auth(token, bearer)
        .send({ attemptId, respuestas: chaside.answers });
    const saved = await submit(completed).expect(201);
    await request(server)
      .delete(`/api/grupos/assignments/test/${chaside.id}`)
      .auth(adminToken, bearer)
      .expect(200);
    try {
      await submit(open).expect(403);
      expect(
        await source.getRepository(Resultado).countBy({ attemptId: open }),
      ).toBe(0);
      expect((await submit(completed).expect(201)).body).toEqual(saved.body);
      await request(server)
        .delete(`/api/tests/${chaside.id}`)
        .auth(adminToken, bearer)
        .expect(409);
    } finally {
      await request(server)
        .post('/api/grupos/assignments')
        .auth(adminToken, bearer)
        .send({ testId: chaside.id, estudianteIds: [user.id] })
        .expect(201);
    }
  });

  it('rolls back a failed insert, leaves the attempt open and accepts the next retry', async () => {
    const token = await login();
    const chaside = await chasideFixture(token);
    const id = await startAttempt(chaside.id, chaside.version, token);
    const submit = () =>
      request(server)
        .post('/api/resultados')
        .auth(token, bearer)
        .send({ attemptId: id, respuestas: chaside.answers });
    await source.query(`
      CREATE FUNCTION fail_synthetic_result() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Fallo sintético posterior al insert'; END;
      $$;
      CREATE TRIGGER fail_synthetic_result AFTER INSERT ON resultados
        FOR EACH ROW EXECUTE FUNCTION fail_synthetic_result();
    `);
    try {
      await submit().expect(500);
      expect(
        await source.getRepository(Resultado).countBy({ attemptId: id }),
      ).toBe(0);
      const status = await request(server)
        .get(`/api/resultados/intentos/${id}`)
        .auth(token, bearer)
        .expect(200);
      expect(status.body).toMatchObject({
        estado: 'abierto',
        resultadoId: null,
        finalizadoEn: null,
      });
    } finally {
      await source.query(
        'DROP TRIGGER fail_synthetic_result ON resultados; DROP FUNCTION fail_synthetic_result();',
      );
    }
    await submit().expect(201);
    expect(
      await source.getRepository(Resultado).countBy({ attemptId: id }),
    ).toBe(1);
  });

  it('preserves the pre-migration result and prevents edits to a stored catalog', async () => {
    const legacy = await source
      .getRepository(Resultado)
      .findOneByOrFail({ id: legacyId });
    expect(legacy).toMatchObject({
      estudiante: 'Nombre histórico sintético',
      testId: 9000,
      testNombre: 'Histórico',
      respuestas: { '1': 'No' },
      perfilVocacional: { total: 1 },
      attemptId: null,
    });
    const response = await request(server)
      .get('/api/resultados?search=histórico sintético')
      .auth(await login(admin), bearer)
      .expect(200);
    expect(response.body).toMatchObject({
      total: 1,
      data: [{ id: legacyId, attemptId: null }],
    });
    const token = await login();
    const chaside = await chasideFixture(token);
    await startAttempt(chaside.id, chaside.version, token);
    const old = await source
      .getRepository(EvaluationCatalog)
      .findOneByOrFail({ version: chaside.version });
    await expect(
      source.query(
        'UPDATE evaluation_catalogs SET preguntas = $1 WHERE version = $2',
        ['[]', chaside.version],
      ),
    ).rejects.toThrow('inmutable');
    await expect(
      source.query('DELETE FROM evaluation_catalogs WHERE version = $1', [
        chaside.version,
      ]),
    ).rejects.toThrow('inmutable');
    expect(
      await source
        .getRepository(EvaluationCatalog)
        .findOneByOrFail({ version: chaside.version }),
    ).toEqual(old);
  });
  it('keeps edits private, validates draft references and rejects stale or incompatible publications', async () => {
    const student = await login();
    const adminToken = await login(admin);
    const test = await chasideFixture(student);
    const path = `/api/tests/${test.id}/edicion`;
    const api = request(server);
    await api.get(path).expect(401);
    await api.get(path).auth(student, bearer).expect(403);
    await api
      .post(path + '/borrador')
      .auth(student, bearer)
      .expect(403);
    const opened = await api
      .post(path + '/borrador')
      .auth(adminToken, bearer)
      .expect(201);
    const { revision, contenido } = (opened.body as EditionBody).draft;
    const question = contenido.preguntas[0];
    const save = (draft: DraftContentDto) =>
      api
        .put(path + '/borrador')
        .auth(adminToken, bearer)
        .send({ revision, contenido: draft });
    await save({
      ...contenido,
      preguntas: [{ ...question, opciones: ['Sí', 'Sí'] }],
    }).expect(400);
    await save({
      ...contenido,
      preguntas: [{ ...question, id: 2_000_000 }],
    }).expect(400);
    await api
      .put(path + '/borrador')
      .auth(adminToken, bearer)
      .send({ revision, contenido: [] })
      .expect(400);
    const structural = {
      ...contenido,
      preguntas: [
        contenido.preguntas[1],
        question,
        ...contenido.preguntas.slice(2),
      ],
    };
    const writes = await Promise.all([save(structural), save(structural)]);
    expect(writes.map(({ status }) => status).sort()).toEqual([200, 409]);
    const saved = writes.find(({ status }) => status === 200)!
      .body as EditionBody;
    expect(saved.issues.length).toBeGreaterThan(0);
    await api
      .post(path + '/publicar')
      .auth(adminToken, bearer)
      .send({ revision: saved.draft.revision })
      .expect(409);
    const current = await api
      .get(`/api/tests/${test.id}/preguntas`)
      .auth(student, bearer)
      .expect(200);
    expect(current.headers['x-catalog-version']).toBe(test.version);
    expect((current.body as Pregunta[])[0].id).toBe(question.id);
    const extra = {
      ...contenido,
      preguntas: [
        ...contenido.preguntas,
        { ...question, id: null, texto: 'Propuesta sintética' },
      ],
    };
    const pending = await api
      .put(path + '/borrador')
      .auth(adminToken, bearer)
      .send({ revision: saved.draft.revision, contenido: extra })
      .expect(200);
    expect((pending.body as EditionBody).issues).toEqual([
      expect.stringContaining('alta o retiro'),
    ]);
  });

  it('publishes once, protects history and scores attempts before and after publication with their own catalogs', async () => {
    const ownerToken = await login();
    const adminToken = await login(admin);
    const test = await chasideFixture(ownerToken);
    const oldHistory = await source
      .getRepository(Resultado)
      .findOneByOrFail({ id: legacyId });
    const old = await startAttempt(test.id, test.version, ownerToken);
    const api = request(server);
    const path = `/api/tests/${test.id}/edicion`;
    const opened = await api
      .post(path + '/borrador')
      .auth(adminToken, bearer)
      .expect(201);
    const {
      draft: { revision },
      current,
    } = opened.body as EditionBody;
    const proposal = {
      ...current,
      nombre: 'Orientación vocacional · revisión sintética',
      instrucciones: 'Lee cada pregunta antes de responder.',
      preguntas: current.preguntas.map((question, index) =>
        index === 0 ? { ...question, texto: question.texto + '  ' } : question,
      ),
    };
    const saveResponse = await api
      .put(path + '/borrador')
      .auth(adminToken, bearer)
      .send({ revision, contenido: proposal })
      .expect(200);
    const saved = saveResponse.body as EditionBody;
    expect(saved.issues).toEqual([]);
    const publish = () =>
      api
        .post(path + '/publicar')
        .auth(adminToken, bearer)
        .send({ revision: saved.draft.revision });
    const confirmations = await Promise.all([publish(), publish()]);
    expect(confirmations.map(({ status }) => status).sort()).toEqual([
      201, 409,
    ]);
    const published = confirmations.find(({ status }) => status === 201)!
      .body as EditionBody;
    expect(published.test).toMatchObject({
      versionPublicada: 1,
      nombre: proposal.nombre,
      instrucciones: proposal.instrucciones,
    });
    expect(published.history).toMatchObject([
      { numero: 1, responsable: 'Administrador' },
      { numero: 0, publicadoEn: null },
    ]);
    const base = await api
      .get(path + '/versiones/0')
      .auth(adminToken, bearer)
      .expect(200);
    expect(
      (base.body as { contenido: DraftContentDto }).contenido.preguntas[0]
        .texto,
    ).toBe(current.preguntas[0].texto);
    await expect(
      source.query(
        'UPDATE questionnaire_publications SET resumen=$1 WHERE "testId"=$2',
        ['modificación', test.id],
      ),
    ).rejects.toThrow('inmutable');

    const second = {
      email: 'segundo-fase5@example.test',
      password: randomBytes(24).toString('hex'),
    };
    const secondStudent = await source.getRepository(User).save({
      email: second.email,
      password: await hash(second.password, 10),
      nombre: 'Segundo estudiante sintético',
      rol: 'student',
    });
    await api
      .post('/api/grupos/assignments')
      .auth(adminToken, bearer)
      .send({ testId: test.id, estudianteIds: [secondStudent.id] })
      .expect(201);
    const secondToken = await login(second);
    const questions = await api
      .get(`/api/tests/${test.id}/preguntas`)
      .auth(secondToken, bearer)
      .expect(200);
    const newVersion = String(questions.headers['x-catalog-version']);
    expect(newVersion).not.toBe(test.version);
    expect(questions.headers['x-publication-version']).toBe('1');
    await api
      .post('/api/resultados/intentos')
      .auth(secondToken, bearer)
      .send({
        testId: test.id,
        versionCatalogo: newVersion,
        versionPublicada: null,
      })
      .expect(409);
    const newAttempt = await api
      .post('/api/resultados/intentos')
      .auth(secondToken, bearer)
      .send({
        testId: test.id,
        versionCatalogo: newVersion,
        versionPublicada: 1,
      })
      .expect(201);

    const submit = (id: string, token: string) =>
      api
        .post('/api/resultados')
        .auth(token, bearer)
        .send({ attemptId: id, respuestas: test.answers })
        .expect(201);
    const firstResult = await submit(old, ownerToken);
    const newId = (newAttempt.body as { id: string }).id;
    const secondResult = await submit(newId, secondToken);
    const firstResultId = (firstResult.body as { id: number }).id;
    const secondResultId = (secondResult.body as { id: number }).id;
    expect((await submit(old, ownerToken)).body).toEqual(firstResult.body);
    const oldResult = await source
      .getRepository(Resultado)
      .findOneByOrFail({ id: firstResultId });
    const newResult = await source
      .getRepository(Resultado)
      .findOneByOrFail({ id: secondResultId });
    expect(oldResult.testNombre).not.toBe(newResult.testNombre);
    expect(oldResult.perfilVocacional).toEqual(newResult.perfilVocacional);
    const attempts = source.getRepository(EvaluationAttempt);
    expect(await attempts.findOneByOrFail({ id: old })).toMatchObject({
      versionCatalogo: test.version,
      versionPublicada: null,
    });
    expect(await attempts.findOneByOrFail({ id: newId })).toMatchObject({
      versionCatalogo: newVersion,
      versionPublicada: 1,
    });
    expect(
      await source.getRepository(Resultado).findOneByOrFail({ id: legacyId }),
    ).toEqual(oldHistory);
    const results = await api
      .get('/api/resultados?tipo=CHASIDE')
      .auth(adminToken, bearer)
      .expect(200);
    expect((results.body as { data: unknown[] }).data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: secondResultId,
          versionPublicada: 1,
        }),
        expect.objectContaining({
          id: firstResultId,
          versionPublicada: null,
        }),
      ]),
    );
  });
  it('serializes duplicate assignment requests and preserves access management permissions', async () => {
    const token = await login();
    const adminToken = await login(admin);
    const test = await chasideFixture(token);
    const api = request(server);
    const created = await api
      .post('/api/grupos')
      .auth(adminToken, bearer)
      .send({ nombre: 'Grupo sintético de concurrencia' })
      .expect(201);
    const groupId = (created.body as { id: number }).id;
    const path = '/api/grupos/assignments';
    const assignment = () =>
      api
        .post(path)
        .auth(adminToken, bearer)
        .send({ testId: test.id, grupoIds: [groupId] })
        .expect(201);
    const results = await Promise.all([assignment(), assignment()]);
    expect(
      results.map((row) => (row.body as { created: number }).created).sort(),
    ).toEqual([0, 1]);
    const listed = await api
      .get(path + `/${test.id}`)
      .auth(adminToken, bearer)
      .query({ kind: 'grupo', recipientId: groupId })
      .expect(200);
    expect(listed.body).toMatchObject({ data: [{ id: groupId }], total: 1 });
    const statusPath = `/api/gestion/estudiantes/${user.id}/evaluaciones`;
    await api.get(statusPath).auth(token, bearer).expect(403);
    const status = await api
      .get(statusPath)
      .auth(adminToken, bearer)
      .expect(200);
    expect(
      (status.body as Array<{ id: number; asignado: boolean }>).find(
        (row) => row.id === test.id,
      ),
    ).toMatchObject({ asignado: true });
  });
  it('rolls back group deletion and commits only the intended changes when retried', async () => {
    const administrator = await login(admin);
    const account = {
      email: 'borrado-grupo@example.test',
      password: randomBytes(24).toString('hex'),
    };
    const api = request(server);
    const creation = await api
      .post('/api/grupos')
      .auth(administrator, bearer)
      .send({ nombre: 'Grupo sintético de rollback', descripcion: 'Prueba' })
      .expect(201);
    const { id: groupId, ...deletedBody } = creation.body as Grupo;
    const users = source.getRepository(User);
    const student = await users.save(
      users.create({
        email: account.email,
        nombre: 'Estudiante del grupo sintético',
        password: await hash(account.password, 10),
        rol: 'student',
        grupoId: groupId,
      }),
    );
    const token = await login(account);
    const questionnaires = await api
      .get('/api/tests')
      .auth(administrator, bearer)
      .expect(200);
    const chaside = (
      questionnaires.body as Array<{ id: number; tipo: string }>
    ).find(({ tipo }) => tipo === 'CHASIDE');
    if (!chaside) throw new Error('Missing synthetic CHASIDE fixture');
    const assignments = source.getRepository(TestAssignment);
    const byGroup = await assignments.save({
      testId: chaside.id,
      grupoId: groupId,
    });
    const direct = await assignments.save({
      testId: chaside.id,
      estudianteId: student.id,
    });
    const questions = await api
      .get(`/api/tests/${chaside.id}/preguntas`)
      .auth(token, bearer)
      .expect(200);
    const attemptId = await startAttempt(
      chaside.id,
      String(questions.headers['x-catalog-version']),
      token,
    );
    await api
      .post('/api/resultados')
      .auth(token, bearer)
      .send({
        attemptId,
        respuestas: Object.fromEntries(
          (questions.body as Pregunta[]).map(({ id }) => [id, 'Sí']),
        ),
      })
      .expect(201);

    const groups = source.getRepository(Grupo);
    const attempts = source.getRepository(EvaluationAttempt);
    const results = source.getRepository(Resultado);
    const inventory = async () => ({
      group: await groups.findOneBy({ id: groupId }),
      user: await users.findOneOrFail({
        where: { id: student.id },
        select: {
          id: true,
          nombre: true,
          email: true,
          rol: true,
          grupoId: true,
        },
      }),
      byGroup: await assignments.findOneBy({ id: byGroup.id }),
      direct: await assignments.findOneByOrFail({ id: direct.id }),
      attempt: await attempts.findOneByOrFail({ id: attemptId }),
      result: await results.findOneByOrFail({ attemptId }),
    });
    const before = await inventory();
    const route = `/api/grupos/${groupId}`;
    await api.delete(route).expect(401);
    await api.delete(route).auth(token, bearer).expect(403);
    expect(await inventory()).toEqual(before);

    await source.query(`
      CREATE FUNCTION fail_synthetic_group_delete() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Fallo sintético después de eliminar el grupo';
      END;
      $$;
      CREATE TRIGGER fail_synthetic_group_delete AFTER DELETE ON grupos
        FOR EACH ROW EXECUTE FUNCTION fail_synthetic_group_delete();
    `);
    try {
      const failed = await api
        .delete(route)
        .auth(administrator, bearer)
        .expect(500);
      expect(failed.body).toMatchObject({
        message: ['Error interno del servidor'],
      });
      expect(await inventory()).toEqual(before);
    } finally {
      await source.query(`
        DROP TRIGGER fail_synthetic_group_delete ON grupos;
        DROP FUNCTION fail_synthetic_group_delete();
      `);
    }

    const removed = await api
      .delete(route)
      .auth(administrator, bearer)
      .expect(200);
    expect(removed.body).toEqual(deletedBody);
    expect(await inventory()).toEqual({
      ...before,
      group: null,
      user: { ...before.user, grupoId: null },
      byGroup: null,
    });
    await api.delete(route).auth(administrator, bearer).expect(404);
  });

  describe('retired question imports', () => {
    const path = '/api/preguntas/bulk';

    it('keeps authentication and role checks on the retired endpoint', async () => {
      const student = await login();
      await request(server).post(path).send([]).expect(401);
      await request(server)
        .post(path)
        .auth(student, bearer)
        .send([])
        .expect(403);
    });

    it('rejects every form of batch without mutating a published questionnaire or its snapshots', async () => {
      const administrator = await login(admin);
      const api = request(server);
      const listed = await api
        .get('/api/tests')
        .auth(administrator, bearer)
        .expect(200);
      const instrument = (
        listed.body as Array<{ id: number; tipo: string }>
      ).find(({ tipo }) => tipo === 'GHQ28')!;
      const editor = `/api/tests/${instrument.id}/edicion`;

      const opened = await api
        .post(editor + '/borrador')
        .auth(administrator, bearer)
        .expect(201);
      const draft = (opened.body as EditionBody).draft;
      const stored = await api
        .put(editor + '/borrador')
        .auth(administrator, bearer)
        .send({
          revision: draft.revision,
          contenido: {
            ...draft.contenido,
            instrucciones:
              'Instrucciones sintéticas para verificar el retiro de la carga.',
          },
        })
        .expect(200);
      const release = await api
        .post(editor + '/publicar')
        .auth(administrator, bearer)
        .send({ revision: (stored.body as EditionBody).draft.revision })
        .expect(201);
      const current = release.body as EditionBody;
      const number = current.test.versionPublicada;
      expect(number).not.toBeNull();

      const questions = source.getRepository(Pregunta);
      const history = source.getRepository(EvaluationCatalog);
      const before = await questions.find({
        where: { testId: instrument.id },
        order: { id: 'ASC' },
      });
      const snapshots = await history.find({
        where: { testId: instrument.id },
        order: { version: 'ASC' },
      });
      const publication = await api
        .get(editor + `/versiones/${number}`)
        .auth(administrator, bearer)
        .expect(200);
      const historicalResult = await source
        .getRepository(Resultado)
        .findOneByOrFail({ id: legacyId });
      const sample = {
        testId: instrument.id,
        texto: 'Pregunta de control sintética',
        opciones: ['A', 'B', 'C', 'D'],
        area: before[0].area,
        tipo: 'GHQ28',
      };

      const totalBefore = await questions.count();
      const batches: object[][] = [
        [sample],
        [{ id: before[0].id }],
        [{ atributoDesconocido: true }],
        [sample, { texto: 7 }],
      ];
      for (const body of batches) {
        const response = await api
          .post(path)
          .auth(administrator, bearer)
          .send(body)
          .expect(410);
        expect((response.body as { message: string[] }).message).toContain(
          'La carga masiva se retiró. Usa el editor versionado de cuestionarios.',
        );
        expect(await questions.count()).toBe(totalBefore);
        expect(
          await questions.find({
            where: { testId: instrument.id },
            order: { id: 'ASC' },
          }),
        ).toEqual(before);
      }

      expect(
        await history.find({
          where: { testId: instrument.id },
          order: { version: 'ASC' },
        }),
      ).toEqual(snapshots);
      const unchanged = await api
        .get(editor + `/versiones/${number}`)
        .auth(administrator, bearer)
        .expect(200);
      expect(unchanged.body).toEqual(publication.body);
      expect(
        await source.getRepository(Resultado).findOneByOrFail({ id: legacyId }),
      ).toEqual(historicalResult);
    });
  });

  it.each(['CHASIDE', 'GHQ28'])(
    'blocks every legacy write against %s',
    async (type) => {
      const token = await login(admin);
      const api = request(server);
      const listed = await api
        .get('/api/tests')
        .auth(token, bearer)
        .expect(200);
      const { id: testId } = (
        listed.body as Array<{ id: number; tipo: string }>
      ).find(({ tipo }) => tipo === type)!;
      const repo = source.getRepository(Pregunta);
      const before = await repo.find({
        where: { testId },
        order: { id: 'ASC' },
      });
      const { id, opciones, area, tipo } = before[0];
      await api
        .post('/api/preguntas')
        .auth(token, bearer)
        .send({ testId, texto: 'Pregunta sintética', opciones, area, tipo })
        .expect(409);
      await api
        .patch(`/api/preguntas/${id}`)
        .auth(token, bearer)
        .send({ texto: 'Otro texto' })
        .expect(409);
      await api.delete(`/api/preguntas/${id}`).auth(token, bearer).expect(409);
      await api
        .delete(`/api/preguntas/test/${testId}`)
        .auth(token, bearer)
        .expect(409);
      for (const action of ['move-up', 'move-down']) {
        await api
          .post(`/api/preguntas/${id}/${action}`)
          .auth(token, bearer)
          .expect(409);
      }
      await api
        .patch(`/api/tests/${testId}`)
        .auth(token, bearer)
        .send({ nombre: 'Nombre sintético' })
        .expect(409);
      await api
        .patch(`/api/tests/${testId}/toggle`)
        .auth(token, bearer)
        .expect(409);
      await api.delete(`/api/tests/${testId}`).auth(token, bearer).expect(409);
      expect(
        await repo.find({ where: { testId }, order: { id: 'ASC' } }),
      ).toEqual(before);
    },
  );

  it('preserves individual insertion for legacy questionnaires until history exists', async () => {
    const token = await login(admin);
    const api = request(server);
    const created = await api
      .post('/api/tests')
      .auth(token, bearer)
      .send({
        nombre: 'Cuestionario local de práctica',
        descripcion: 'Material sintético sin instrumento psicométrico',
        tiempo: '5 min',
        preguntas: 1,
        tipo: 'PRACTICA',
      })
      .expect(201);
    const testId = (created.body as { id: number }).id;
    const input = {
      testId,
      texto: 'Pregunta sintética',
      opciones: ['A', 'B'],
      area: 'Práctica',
      tipo: 'Práctica',
    };
    const inserted = await api
      .post('/api/preguntas')
      .auth(token, bearer)
      .send(input)
      .expect(201);
    expect(inserted.body).toMatchObject(input);
    const question = inserted.body as Pregunta;
    const student = await login();
    const instrument = await chasideFixture(student);
    await startAttempt(instrument.id, instrument.version, student);
    const snapshot = await source
      .getRepository(EvaluationCatalog)
      .findOneByOrFail({ version: instrument.version });
    await source.getRepository(EvaluationCatalog).insert({
      version: randomBytes(32).toString('hex'),
      testId,
      instrumento: snapshot.instrumento,
      preguntas: snapshot.preguntas.map((item) => ({ ...item, testId })),
    });
    await api
      .post('/api/preguntas')
      .auth(token, bearer)
      .send(input)
      .expect(409);
    await api
      .patch(`/api/preguntas/${question.id}`)
      .auth(token, bearer)
      .send({ texto: 'Texto posterior' })
      .expect(409);
    await api
      .patch(`/api/tests/${testId}`)
      .auth(token, bearer)
      .send({ nombre: 'Nombre posterior' })
      .expect(409);
    expect(await source.getRepository(Pregunta).findBy({ testId })).toEqual([
      question,
    ]);
  });
  it.each([
    ['CHASIDE', 98],
    ['GHQ28', 28],
  ])(
    'resumes %s without replacing its timer or scoring engine',
    async (type, count) => {
      const api = request(server);
      const administrator = await login(admin);
      const owner = await source.getRepository(User).save({
        nombre: 'Participante sintético ' + type,
        email: 'workflow-' + type.toLowerCase() + '@example.test',
        password: await hash(randomBytes(16).toString('hex'), 4),
        rol: 'student',
      });
      const student = jwt.sign({ sub: owner.id });
      const listed = await api
        .get('/api/tests')
        .auth(administrator, bearer)
        .expect(200);
      const { id: testId } = (
        listed.body as Array<{ id: number; tipo: string }>
      ).find(({ tipo }) => tipo === type)!;
      await api
        .post('/api/grupos/assignments')
        .auth(administrator, bearer)
        .send({ testId, estudianteIds: [owner.id] })
        .expect(201);
      const prior = process.env.EVALUATION_WORKFLOW;
      process.env.EVALUATION_WORKFLOW = '1';
      try {
        const start = () =>
          api
            .post('/api/evaluaciones/intentos')
            .auth(student, bearer)
            .send({ testId })
            .expect(201);
        const started = await start();
        const { id } = started.body as { id: string };
        const path = '/api/evaluaciones/intentos/' + id;
        const resume = () =>
          api
            .get(path + '/progreso')
            .auth(student, bearer)
            .expect(200);
        const initial = await resume();
        const { preguntas, versionCatalogo } = initial.body as {
          preguntas: Array<{ id: number; opciones: string[] }>;
          versionCatalogo: string;
        };
        expect(preguntas).toHaveLength(count);
        expect(initial.body).toMatchObject({
          instrumento: type,
          venceEn: null,
          revision: 0,
        });
        const answers = Object.fromEntries(
          preguntas.map(({ id: question, opciones }) => [
            question,
            opciones[0],
          ]),
        );
        await api
          .put(path + '/progreso')
          .auth(student, bearer)
          .send({
            revision: 0,
            operacionId: randomUUID(),
            cambios: answers,
            ultimaPregunta: String(preguntas[count - 1].id),
          })
          .expect(200);
        const repeated = await start();
        expect(repeated.body).toEqual(started.body);
        await resume().then(({ body }) =>
          expect(body).toMatchObject({
            respuestas: answers,
            revision: 1,
            ultimaPregunta: String(preguntas[count - 1].id),
            versionCatalogo,
          }),
        );
        const legacySubmit = () =>
          api
            .post('/api/resultados')
            .auth(student, bearer)
            .send({ attemptId: id, respuestas: answers });
        await legacySubmit().expect(409);
        const confirmed = await resume();
        process.env.EVALUATION_WORKFLOW = '0';
        await api
          .get('/api/evaluaciones/disponibles')
          .auth(student, bearer)
          .expect(404);
        await api.get('/api/tests/available').auth(student, bearer).expect(200);
        await api
          .post('/api/resultados/intentos')
          .auth(student, bearer)
          .send({ testId, versionCatalogo })
          .expect(409);
        await legacySubmit().expect(409);
        expect(
          await source.getRepository(Resultado).countBy({ attemptId: id }),
        ).toBe(0);
        process.env.EVALUATION_WORKFLOW = '1';
        expect((await resume()).body).toEqual(confirmed.body);
        const finish = (revision: number) =>
          api
            .post(path + '/finalizar')
            .auth(student, bearer)
            .send({ revision });
        const updated = {
          ...answers,
          [preguntas[0].id]: preguntas[0].opciones[1],
        };
        const [written, finished] = await Promise.all([
          api
            .put(path + '/progreso')
            .auth(student, bearer)
            .send({
              revision: 1,
              operacionId: randomUUID(),
              cambios: { [preguntas[0].id]: preguntas[0].opciones[1] },
              ultimaPregunta: String(preguntas[0].id),
            }),
          finish(1),
        ]);
        expect([
          [200, 409],
          [409, 201],
        ]).toContainEqual([written.status, finished.status]);
        if (written.status === 200) await finish(2).expect(201);
        const result = await source
          .getRepository(Resultado)
          .findOneByOrFail({ attemptId: id });
        expect(result).toMatchObject({
          tipo: type,
          respuestas: written.status === 200 ? updated : answers,
          resumenPersonalizado: null,
        });
        expect(result.perfilVocacional).not.toBeNull();
      } finally {
        if (prior === undefined) delete process.env.EVALUATION_WORKFLOW;
        else process.env.EVALUATION_WORKFLOW = prior;
      }
    },
  );

  it('publishes a five-type questionnaire, resumes a revision and authorizes one new attempt', async () => {
    const api = request(server);
    const adminToken = await login(admin);
    const owner = await login();
    const other = await source.getRepository(User).save({
      nombre: 'Segundo estudiante sintético',
      email: 'segundo-workflow@example.test',
      password: await hash(randomBytes(16).toString('hex'), 4),
      rol: 'student',
    });
    const outsider = jwt.sign({ sub: other.id });
    const kind = ['unica', 'multiple', 'binaria', 'likert', 'abierta'] as const;
    const questions = kind.map((item, i) => ({
      id: randomUUID(),
      text: 'Pregunta sintética ' + i,
      help: '',
      kind: item,
      required: item !== 'abierta',
      options:
        item === 'abierta'
          ? []
          : (item === 'binaria' ? ['Sí', 'No'] : ['Opción A', 'Opción B']).map(
              (label, j) => ({
                id: randomUUID(),
                label,
                points: j + 1,
                ...(item === 'likert' ? { value: j + 1 } : {}),
              }),
            ),
      maxSelection: item === 'multiple' ? 2 : null,
      maxLength: item === 'abierta' ? 40 : null,
    }));
    const content = {
      name: 'Cuestionario sintético',
      description: '',
      instructions: 'Responder en orden',
      category: 'Prueba',
      durationMinutes: 10,
      scored: true,
      questions,
    };
    const prior = process.env.EVALUATION_WORKFLOW;
    process.env.EVALUATION_WORKFLOW = '1';
    try {
      const root = '/api/tests/personalizados';
      await api
        .post(root)
        .auth(owner, bearer)
        .send({ contenido: content })
        .expect(403);
      const created = (
        await api
          .post(root)
          .auth(adminToken, bearer)
          .send({ contenido: content })
          .expect(201)
      ).body as {
        test: { id: number };
        draft: { revision: string };
      };
      const testId = created.test.id;
      const path = root + '/' + testId;
      const assign = () =>
        api
          .post('/api/grupos/assignments')
          .auth(adminToken, bearer)
          .send({ testId, estudianteIds: [user.id] });
      await assign().expect(400);
      await api
        .post(path + '/publicar')
        .auth(adminToken, bearer)
        .send({ revision: randomUUID() })
        .expect(409);
      await api
        .post(path + '/publicar')
        .auth(adminToken, bearer)
        .send({ revision: created.draft.revision })
        .expect(201);
      await assign().expect(201);
      const start = () =>
        api
          .post('/api/evaluaciones/intentos')
          .auth(owner, bearer)
          .send({ testId });
      await start().expect(403);
      await api
        .patch(path + '/disponibilidad')
        .auth(adminToken, bearer)
        .send({ activo: true })
        .expect(200);
      const [one, two] = await Promise.all([
        start().expect(201),
        start().expect(201),
      ]);
      const { id } = one.body as { id: string };
      expect(two.body).toMatchObject({ id });
      const attempt = '/api/evaluaciones/intentos/' + id;
      await api.get(attempt + '/progreso').expect(401);
      await api
        .get(attempt + '/progreso')
        .auth(outsider, bearer)
        .expect(404);
      const answers = Object.fromEntries(
        questions
          .slice(0, 4)
          .map((q) => [
            q.id,
            q.kind === 'multiple'
              ? q.options.map((o) => o.id)
              : q.options[0].id,
          ]),
      );
      const operation = {
        revision: 0,
        operacionId: randomUUID(),
        cambios: answers,
        ultimaPregunta: questions[3].id,
      };
      const save = (payload: object) =>
        api
          .put(attempt + '/progreso')
          .auth(owner, bearer)
          .send(payload);
      await save(operation)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({ revision: 1, respondidas: 4 }),
        );
      await save(operation).expect(200);
      await save({ ...operation, operacionId: randomUUID() }).expect(409);
      const resume = await api
        .get(attempt + '/progreso')
        .auth(owner, bearer)
        .expect(200);
      expect(resume.body).toMatchObject({
        respuestas: answers,
        ultimaPregunta: questions[3].id,
        versionPublicada: 1,
      });
      expect(JSON.stringify(resume.body)).not.toContain('"points"');
      const assignedPath = '/api/evaluaciones/disponibles';
      await api
        .get(assignedPath)
        .auth(owner, bearer)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: testId,
                estado: 'en_progreso',
                respondidas: 4,
              }),
            ]),
          ),
        );
      const group = await source.getRepository(Grupo).save({
        nombre: 'Grupo sintético de continuidad',
      });
      await source.getRepository(User).update(user.id, { grupoId: group.id });
      await api
        .post('/api/grupos/assignments')
        .auth(adminToken, bearer)
        .send({ testId, grupoIds: [group.id] })
        .expect(201);
      const duplicated = await api
        .get(assignedPath)
        .auth(owner, bearer)
        .expect(200);
      expect(
        (duplicated.body as Array<{ id: number }>).filter(
          (item) => item.id === testId,
        ),
      ).toHaveLength(1);
      const changes = await api
        .post(path + '/borrador')
        .auth(adminToken, bearer)
        .expect(201);
      const draftRevision = (changes.body as { draft: { revision: string } })
        .draft.revision;
      const edited = await api
        .put(path + '/borrador')
        .auth(adminToken, bearer)
        .send({
          revision: draftRevision,
          contenido: {
            ...content,
            instructions: 'Instrucciones de la segunda versión',
          },
        })
        .expect(200);
      const publish = () =>
        api
          .post(path + '/publicar')
          .auth(adminToken, bearer)
          .send({
            revision: (edited.body as { draft: { revision: string } }).draft
              .revision,
          });
      const publications = await Promise.all([publish(), publish()]);
      expect(publications.map(({ status }) => status).sort()).toEqual([
        201, 409,
      ]);
      await api
        .get(attempt + '/progreso')
        .auth(owner, bearer)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            versionPublicada: 1,
            instrucciones: content.instructions,
          }),
        );
      const [assignment] = await source
        .getRepository(TestAssignment)
        .findBy({ testId, estudianteId: user.id });
      await api
        .delete('/api/grupos/assignments/' + assignment.id)
        .auth(adminToken, bearer)
        .expect(200);
      await save(operation).expect(200);
      const groupAssignment = await source
        .getRepository(TestAssignment)
        .findOneByOrFail({ testId, grupoId: group.id });
      await api
        .delete('/api/grupos/assignments/' + groupAssignment.id)
        .auth(adminToken, bearer)
        .expect(200);
      await save(operation).expect(403);
      await api
        .get(attempt + '/progreso')
        .auth(owner, bearer)
        .expect(403);
      await assign().expect(201);
      await start()
        .expect(201)
        .expect(({ body }) => expect(body).toMatchObject({ id }));
      const finish = () =>
        api
          .post(attempt + '/finalizar')
          .auth(owner, bearer)
          .send({ revision: 1 });
      const results = await Promise.all([
        finish().expect(201),
        finish().expect(201),
      ]);
      expect(results[0].body).toEqual(results[1].body);
      expect(
        await source.getRepository(Resultado).countBy({ attemptId: id }),
      ).toBe(1);
      expect(
        await source.getRepository(Resultado).findOneBy({ attemptId: id }),
      ).toMatchObject({
        resumenPersonalizado: { puntuado: true, obtenido: 6, maximo: 9 },
        perfilVocacional: null,
      });
      await save(operation).expect(409);
      await start().expect(409);
      await api
        .get(assignedPath)
        .auth(owner, bearer)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: testId,
                estado: 'finalizado',
                porcentaje: 100,
                porcentajeRespuestas: 80,
              }),
            ]),
          ),
        );
      const tracking = '/api/evaluaciones/seguimiento';
      await api.get(tracking).auth(owner, bearer).expect(403);
      const report = await api
        .get(tracking + '?testId=' + testId)
        .auth(adminToken, bearer)
        .expect(200);
      expect(report.body).toMatchObject({
        totales: { evaluaciones: 1, finalizado: 1 },
      });
      expect(JSON.stringify(report.body)).not.toContain('"respuestas"');
      const retry = tracking + '/' + user.id + '/' + testId + '/autorizar';
      await api
        .post(retry)
        .auth(adminToken, bearer)
        .send({ motivo: 'Ensayo de autorización individual' })
        .expect(201);
      await api
        .post(retry)
        .auth(adminToken, bearer)
        .send({ motivo: 'Duplicada' })
        .expect(409);
      const [next, parallel] = await Promise.all([
        start().expect(201),
        start().expect(201),
      ]);
      expect(next.body).not.toMatchObject({ id });
      expect(next.body).toMatchObject({ versionPublicada: 2 });
      expect(parallel.body).toMatchObject(next.body as { id: string });
      const retryId = (next.body as { id: string }).id;
      await api
        .post(attempt + '/finalizar')
        .auth(owner, bearer)
        .send({ revision: 1 })
        .expect(201)
        .expect(({ body }) => expect(body).toEqual(results[0].body));
      await source.query(
        `
        UPDATE evaluation_attempts SET "iniciadoEn"=clock_timestamp()-interval '2 minutes',
          "venceEn"=clock_timestamp()-interval '1 minute' WHERE id=$1
      `,
        [retryId],
      );
      await api
        .put('/api/evaluaciones/intentos/' + retryId + '/progreso')
        .auth(owner, bearer)
        .send(operation)
        .expect(409);
      await api
        .post('/api/evaluaciones/intentos/' + retryId + '/finalizar')
        .auth(owner, bearer)
        .send({ revision: 0 })
        .expect(409);
      await api
        .get(assignedPath)
        .auth(owner, bearer)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ id: testId, estado: 'agotado' }),
            ]),
          ),
        );
      expect(await source.getRepository(Resultado).countBy({ testId })).toBe(1);
    } finally {
      if (prior === undefined) delete process.env.EVALUATION_WORKFLOW;
      else process.env.EVALUATION_WORKFLOW = prior;
    }
  });
});
