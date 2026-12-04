import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hash } from 'bcrypt';
import request from 'supertest';
import type { Repository } from 'typeorm';
import { User } from '../src/auth/entities/user.entity';
import { JWT_SCOPE } from '../src/auth/auth.config';
import { Pregunta } from '../src/preguntas/entities/pregunta.entity';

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
    await app.init();
    server = app.getHttpServer();
    jwt = app.get(JwtService);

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
      .patch(`/api/tests/${test.id}`)
      .auth(token, { type: 'bearer' })
      .send({ activo: test.activo })
      .expect(200);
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
      .post('/api/resultados')
      .auth(studentToken, student)
      .send({
        testId: denied.id,
        versionCatalogo: 'a'.repeat(64),
        respuestas: {},
      })
      .expect(403);

    const response = await agent
      .get(`/api/tests/${allowed.id}/preguntas`)
      .auth(studentToken, student)
      .expect(200);
    const questions = response.body as Pregunta[];
    const [question] = questions;
    const versionCatalogo = String(response.headers['x-catalog-version']);
    expect(versionCatalogo).toMatch(/^[a-f0-9]{64}$/);
    const answers = {
      testId: allowed.id,
      versionCatalogo,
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
      .get('/api/resultados')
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

  it('persists a complete GHQ-28 and never inserts invalid, inactive or stale submissions', async () => {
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
    const payload = {
      testId: ghq.id,
      versionCatalogo: String(snapshot.headers['x-catalog-version']),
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

    await agent
      .patch(`/api/tests/${ghq.id}/toggle`)
      .auth(adminToken, bearer)
      .expect(200);
    await agent
      .get(`/api/tests/${ghq.id}/preguntas`)
      .auth(studentToken, bearer)
      .expect(403);
    await submit(payload).expect(403);
    await agent
      .patch(`/api/tests/${ghq.id}/toggle`)
      .auth(adminToken, bearer)
      .expect(200);

    const updateQuestion = (texto: string) =>
      agent
        .patch(`/api/preguntas/${first.id}`)
        .auth(adminToken, bearer)
        .send({ texto })
        .expect(200);
    await updateQuestion(first.texto + ' (edición de prueba)');
    await submit(payload).expect(409);
    const rejected = await agent
      .get('/api/resultados')
      .auth(adminToken, bearer)
      .expect(200);
    expect(rejected.body).toMatchObject({ total });

    const current = await agent
      .get(`/api/tests/${ghq.id}/preguntas`)
      .auth(studentToken, bearer)
      .expect(200);
    await submit({
      ...payload,
      versionCatalogo: String(current.headers['x-catalog-version']),
    }).expect(201);
    const after = await agent
      .get('/api/resultados?tipo=GHQ28')
      .auth(adminToken, bearer)
      .expect(200);
    expect(after.body).toMatchObject({
      total: 1,
      data: [
        {
          tipo: 'GHQ28',
          respuestas: payload.respuestas,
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
  });
});
