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
  let app: INestApplication<Server> | undefined;
  let moduleFixture: TestingModule | undefined;
  let server: Server;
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
    }).sign({ sub: user.id, email: user.email, rol: user.rol });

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
});
