import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { openCheckedDataSource } from '../src/database/checked-data-source';
import { databaseOptions } from '../src/database/database-options';
import {
  migrateDatabase,
  verifyMigrationSource,
} from '../src/database/guarded-migrations';
import { Baseline1760000000000 } from '../src/database/migrations/1760000000000-baseline';
import { checkDatabaseSchema } from '../src/database/schema-compatibility';

const run = promisify(execFile);
const image =
  'postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7';

describe('PostgreSQL migrations (e2e)', () => {
  const container = 'tesis-migrations-' + randomBytes(8).toString('hex');
  const user = 'tesis_migrations';
  const password = randomBytes(24).toString('hex');
  let control: DataSource;
  let db: DataSource;
  let started = false;
  let port: number;
  let caseNumber = 0;

  const options = (database: string): DataSourceOptions => ({
    ...databaseOptions(),
    type: 'postgres',
    host: '127.0.0.1',
    port,
    username: user,
    password,
    database,
  });

  async function createDatabase(database: string) {
    // Names are fixed by this suite. Never use credentials or a database from the parent task.
    if (!/^fixture_[0-9]+$/.test(database))
      throw new Error('Invalid fixture name');
    await control.query(`CREATE DATABASE ${database}`);
    return new DataSource(options(database)).initialize();
  }

  async function legacy(source = db) {
    const runner = source.createQueryRunner();
    try {
      await new Baseline1760000000000().up(runner);
    } finally {
      await runner.release();
    }
  }

  async function migrateLegacyPhase(count: 2 | 3 | 4) {
    const old = await new DataSource({
      ...db.options,
      migrations: Object.values(databaseOptions().migrations ?? {}).slice(
        0,
        count,
      ),
    }).initialize();
    try {
      expect(await old.runMigrations()).toHaveLength(count);
    } finally {
      await old.destroy();
    }
  }

  async function addLegacyResult() {
    await db.query(`
      INSERT INTO resultados (estudiante, "testId", "testNombre", respuestas, "perfilVocacional")
      VALUES ('Histórico sintético', 999, 'Cuestionario retirado', '{"21":"No"}', '{"total":0}')
    `);
  }

  async function hasMigrationTable() {
    const rows = await db.query<Array<{ has_history: boolean }>>(
      "SELECT to_regclass('public.migrations') IS NOT NULL AS has_history",
    );
    return rows[0].has_history;
  }

  beforeAll(async () => {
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
        'POSTGRES_USER=' + user,
        '--env',
        'POSTGRES_DB=' + user,
        image,
      ],
      {
        env: { ...process.env, POSTGRES_PASSWORD: password },
        timeout: 120_000,
      },
    );
    started = true;
    const { stdout } = await run('docker', ['port', container, '5432/tcp']);
    const match = /^127\.0\.0\.1:(\d+)$/.exec(stdout.trim());
    if (!match) throw new Error('No loopback port for the test database');
    port = Number(match[1]);
    for (let attempt = 0; ; attempt++) {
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
            user,
            '-d',
            user,
          ],
          { timeout: 2000 },
        );
        break;
      } catch (error) {
        if (attempt === 29) throw error;
        await delay(500);
      }
    }
    control = await new DataSource(options(user)).initialize();
  }, 150_000);

  beforeEach(async () => {
    db = await createDatabase('fixture_' + ++caseNumber);
  });

  afterEach(async () => {
    if (db?.isInitialized) await db.destroy();
  });

  afterAll(async () => {
    try {
      if (control?.isInitialized) await control.destroy();
    } finally {
      if (started)
        await run('docker', ['stop', '--time', '2', container], {
          timeout: 10_000,
        });
    }
  }, 15_000);

  it('inspects an empty database without creating history and migrates it exactly once', async () => {
    await expect(verifyMigrationSource(db)).resolves.toBe('vacio');
    await expect(openCheckedDataSource(db.options)).rejects.toThrow(
      'migraciones pendientes',
    );
    expect(await hasMigrationTable()).toBe(false);
    await expect(migrateDatabase(db)).resolves.toHaveLength(5);
    await expect(migrateDatabase(db)).resolves.toEqual([]);
    await expect(checkDatabaseSchema(db.manager)).resolves.toBe('listo');
    const appConnection = await openCheckedDataSource(db.options);
    await appConnection.destroy();
  });

  it('migrates a Phase 4 database incrementally without rewriting historical data', async () => {
    await migrateLegacyPhase(2);
    await addLegacyResult();
    const historical = await db.query<Array<Record<string, unknown>>>(
      'SELECT * FROM resultados',
    );
    await expect(verifyMigrationSource(db)).resolves.toBe('fase4');
    await expect(openCheckedDataSource(db.options)).rejects.toThrow(
      'migraciones pendientes',
    );
    const applied = await migrateDatabase(db);
    expect(applied.map((row) => row.name)).toEqual([
      'QuestionnairePublications1760000002000',
      'PerformanceIndexes1760000003000',
      'QuestionnaireWorkflow1760000004000',
    ]);
    expect(await db.query('SELECT * FROM resultados')).toEqual(
      historical.map((row) => ({ ...row, resumenPersonalizado: null })),
    );
    await expect(verifyMigrationSource(db)).resolves.toBe('listo');
  });

  it('preserves a historical result for a retired questionnaire when adopting a legacy schema', async () => {
    await legacy();
    await addLegacyResult();
    const before: unknown = await db.query('SELECT * FROM resultados');
    await expect(verifyMigrationSource(db)).resolves.toBe('heredado');
    await expect(openCheckedDataSource(db.options)).rejects.toThrow(
      'migraciones pendientes',
    );
    expect(await hasMigrationTable()).toBe(false);
    await expect(migrateDatabase(db)).resolves.toHaveLength(5);
    expect(await db.query('SELECT * FROM resultados')).toEqual(
      (before as Array<Record<string, unknown>>).map((row) => ({
        ...row,
        attemptId: null,
        resumenPersonalizado: null,
      })),
    );
  });

  it.each([
    [
      'ALTER TABLE users RENAME COLUMN nombre TO nombre_inesperado',
      'users.nombre',
    ],
    ['ALTER TABLE tests ALTER COLUMN preguntas TYPE bigint', 'tests.preguntas'],
    [
      'ALTER TABLE test_assignments DROP CONSTRAINT "test_assignments_testId_fkey"',
      'Restricciones incompatibles en test_assignments',
    ],
    [
      'ALTER TABLE resultados ALTER COLUMN respuestas DROP NOT NULL',
      'resultados.respuestas',
    ],
    [
      "ALTER TABLE users ALTER COLUMN id SET DEFAULT nextval('tests_id_seq')",
      'users.id',
    ],
  ])(
    'rejects incompatible legacy DDL without adding a migration table (%s)',
    async (ddl, problem) => {
      await legacy();
      await db.query(ddl);
      await expect(verifyMigrationSource(db)).rejects.toThrow(problem);
      await expect(migrateDatabase(db)).rejects.toThrow(problem);
      await expect(openCheckedDataSource(db.options)).rejects.toThrow(problem);
      expect(await hasMigrationTable()).toBe(false);
    },
  );

  it('reports orphan relations and duplicates without correcting the records', async () => {
    await legacy();
    await db.query(`
      INSERT INTO preguntas ("testId", texto, opciones, area, tipo) VALUES (999, 'Caso sintético', '[]', 'E', 'Interes');
      INSERT INTO tests (nombre, descripcion, tiempo, preguntas) VALUES ('Sintético', 'Prueba', '30', 98);
      INSERT INTO test_assignments ("testId") VALUES (1), (1);
    `);
    await expect(verifyMigrationSource(db)).rejects.toThrow(
      'preguntas con cuestionario inexistente: 1',
    );
    await expect(migrateDatabase(db)).rejects.toThrow(
      'asignaciones duplicadas: 1',
    );
    expect(await hasMigrationTable()).toBe(false);
    expect(
      await db.query('SELECT count(*)::int AS total FROM preguntas'),
    ).toEqual([{ total: 1 }]);
  });

  it('rejects a history claiming the migration ran if an immutability trigger is disabled', async () => {
    await migrateDatabase(db);
    await db.query(
      'ALTER TABLE evaluation_catalogs DISABLE TRIGGER protect_evaluation_catalog_rows',
    );
    await expect(openCheckedDataSource(db.options)).rejects.toThrow(
      'Disparadores incompatibles',
    );
    await expect(verifyMigrationSource(db)).rejects.toThrow(
      'Disparadores incompatibles',
    );
  });

  it.each([
    [
      'missing performance index',
      'DROP INDEX ix_results_type_date_id',
      'Índices de rendimiento incompatibles',
    ],
    [
      'changed instrument allowlist',
      `ALTER TABLE evaluation_catalogs DROP CONSTRAINT evaluation_catalogs_instrumento_check,
        ADD CHECK (instrumento::text = ANY (ARRAY[('CHASIDE'::varchar)::text, ('OTHER'::varchar)::text]))`,
      'Restricciones incompatibles en evaluation_catalogs',
    ],
    [
      'missing instrument check',
      'ALTER TABLE evaluation_catalogs DROP CONSTRAINT evaluation_catalogs_instrumento_check',
      'Restricciones incompatibles en evaluation_catalogs',
    ],
    [
      'unvalidated instrument check in the restored form',
      `ALTER TABLE evaluation_catalogs DROP CONSTRAINT evaluation_catalogs_instrumento_check,
        ADD CHECK (instrumento::text = ANY (ARRAY[('CHASIDE'::varchar)::text, ('GHQ28'::varchar)::text])) NOT VALID`,
      'Restricciones incompatibles en evaluation_catalogs',
    ],
    [
      'changed foreign key delete action',
      `ALTER TABLE test_assignments DROP CONSTRAINT "test_assignments_testId_fkey",
        ADD FOREIGN KEY ("testId") REFERENCES tests(id) ON DELETE RESTRICT`,
      'Restricciones incompatibles en test_assignments',
    ],
    [
      'missing unique constraint',
      'ALTER TABLE users DROP CONSTRAINT users_email_key',
      'Restricciones incompatibles en users',
    ],
    [
      'incorrect sequence',
      'ALTER SEQUENCE users_id_seq INCREMENT BY 2',
      'users.id',
    ],
    [
      'missing migration entry',
      "DELETE FROM migrations WHERE name = 'EvaluationAttempts1760000001000'",
      'desordenadas',
    ],
    [
      'out-of-order migration entries',
      'UPDATE migrations SET id = 10 - id',
      'desordenadas',
    ],
  ])(
    'rejects a migrated schema with %s',
    async (_description, sql, problem) => {
      await migrateDatabase(db);
      await db.query(sql);
      await expect(verifyMigrationSource(db)).rejects.toThrow(problem);
      await expect(openCheckedDataSource(db.options)).rejects.toThrow(problem);
    },
  );

  it('rolls back the baseline DDL and history when creating the second migration fails', async () => {
    await db.query(`
      CREATE FUNCTION fail_test_migration() RETURNS event_trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_event_trigger_ddl_commands() WHERE object_identity = 'public.evaluation_attempts') THEN
          RAISE EXCEPTION 'Fallo sintético en la segunda migración';
        END IF;
      END;
      $$;
      CREATE EVENT TRIGGER fail_test_migration ON ddl_command_end
        WHEN TAG IN ('CREATE TABLE') EXECUTE FUNCTION fail_test_migration();
    `);
    await expect(migrateDatabase(db)).rejects.toThrow(
      'Fallo sintético en la segunda migración',
    );
    await expect(checkDatabaseSchema(db.manager)).resolves.toBe('vacio');
    expect(await hasMigrationTable()).toBe(false);
    await db.query('DROP EVENT TRIGGER fail_test_migration');
    await expect(migrateDatabase(db)).resolves.toHaveLength(5);
  });

  it('rolls back earlier index creation if the performance migration fails', async () => {
    await migrateLegacyPhase(3);
    await addLegacyResult();
    const original: unknown = await db.query('SELECT * FROM resultados');
    await db.query(
      'CREATE INDEX ix_assignments_group_test ON test_assignments (id)',
    );
    await expect(migrateDatabase(db)).rejects.toThrow(
      'ix_assignments_group_test',
    );
    await expect(verifyMigrationSource(db)).resolves.toBe('fase5');
    expect(
      await db.query(
        "SELECT to_regclass('public.ix_assignments_student_test') AS created",
      ),
    ).toEqual([{ created: null }]);
    expect(await db.query('SELECT * FROM resultados')).toEqual(original);
    await db.query('DROP INDEX ix_assignments_group_test');
    const applied = await migrateDatabase(db);
    expect(applied.map(({ name }) => name)).toEqual([
      'PerformanceIndexes1760000003000',
      'QuestionnaireWorkflow1760000004000',
    ]);
    await expect(migrateDatabase(db)).resolves.toEqual([]);
  });

  it('conserva los intentos previos y exige resolución cuando existen varios abiertos', async () => {
    await migrateLegacyPhase(4);
    await db.query(`
      INSERT INTO users(email,password,nombre,rol) VALUES ('a@example.test','fixture','A','student'),('b@example.test','fixture','B','student');
      INSERT INTO tests(nombre,descripcion,tiempo,preguntas,tipo) VALUES ('Sintético','','15 min',1,'GHQ28');
      INSERT INTO evaluation_catalogs(version,"testId",instrumento,preguntas) VALUES (repeat('a',64),1,'GHQ28','[]');
      INSERT INTO evaluation_attempts(id,"studentId","testId","testNombre","versionCatalogo") VALUES
        ('00000000-0000-4000-8000-000000000001',1,1,'Sintético',repeat('a',64)),
        ('00000000-0000-4000-8000-000000000002',1,1,'Sintético',repeat('a',64)),
        ('00000000-0000-4000-8000-000000000003',2,1,'Sintético',repeat('a',64));
      INSERT INTO resultados(estudiante,"testId","testNombre",respuestas,"attemptId") VALUES
        ('B',1,'Sintético','{}','00000000-0000-4000-8000-000000000003');
    `);
    const before = await db.query<unknown[]>(
      'SELECT * FROM evaluation_attempts ORDER BY id',
    );
    await expect(verifyMigrationSource(db)).resolves.toBe('fase6');
    await expect(migrateDatabase(db)).resolves.toHaveLength(1);
    expect(
      await db.query('SELECT * FROM evaluation_attempts ORDER BY id'),
    ).toEqual(before);
    expect(
      await db.query(
        'SELECT * FROM evaluation_participations ORDER BY "studentId"',
      ),
    ).toEqual([
      { studentId: 1, testId: 1, attemptId: null, conflicto: true },
      {
        studentId: 2,
        testId: 1,
        attemptId: '00000000-0000-4000-8000-000000000003',
        conflicto: false,
      },
    ]);
    expect(await db.query('SELECT * FROM evaluation_attempt_progress')).toEqual(
      [],
    );
  });

  it.each([
    ['heredado', 5],
    ['fase4', 3],
    ['fase5', 2],
    ['fase6', 1],
    ['listo', 0],
  ] as const)(
    'restores a custom-format backup from %s without schema changes',
    async (state, pending) => {
      if (state === 'heredado') await legacy();
      else if (state === 'fase4') await migrateLegacyPhase(2);
      else if (state === 'fase5') await migrateLegacyPhase(3);
      else if (state === 'fase6') await migrateLegacyPhase(4);
      else await migrateDatabase(db);
      await expect(verifyMigrationSource(db)).resolves.toBe(state);
      await addLegacyResult();
      await db.query("INSERT INTO grupos (nombre) VALUES ('Grupo sintético')");
      const backupFile = '/tmp/tesis-fixture.dump';
      const origin = db.options.database as string;
      const destination = 'fixture_' + ++caseNumber;
      const restored = await createDatabase(destination);
      try {
        await run('docker', [
          'exec',
          container,
          'pg_dump',
          '-U',
          user,
          '-d',
          origin,
          '--format=custom',
          '--file',
          backupFile,
        ]);
        await run('docker', [
          'exec',
          container,
          'pg_restore',
          '-U',
          user,
          '-d',
          destination,
          '--single-transaction',
          '--exit-on-error',
          '--no-owner',
          backupFile,
        ]);
        await expect(verifyMigrationSource(restored)).resolves.toBe(state);
        if (state === 'fase5') {
          await expect(openCheckedDataSource(restored.options)).rejects.toThrow(
            'migraciones pendientes',
          );
        }
        if (state === 'listo') {
          const history: unknown = await db.query(
            'SELECT name, timestamp FROM migrations ORDER BY id',
          );
          expect(
            await restored.query(
              'SELECT name, timestamp FROM migrations ORDER BY id',
            ),
          ).toEqual(history);
        }
        await expect(migrateDatabase(restored)).resolves.toHaveLength(pending);
        await expect(verifyMigrationSource(restored)).resolves.toBe('listo');
        await expect(migrateDatabase(restored)).resolves.toEqual([]);
        const appConnection = await openCheckedDataSource(restored.options);
        await appConnection.destroy();
        expect(
          await restored.query('SELECT id, "attemptId" FROM resultados'),
        ).toEqual([{ id: 1, attemptId: null }]);
        expect(
          await restored.query(
            "INSERT INTO grupos (nombre) VALUES ('Otro sintético') RETURNING id",
          ),
        ).toEqual([{ id: 2 }]);
        await expect(
          restored.query(
            'INSERT INTO test_assignments ("testId") VALUES (999)',
          ),
        ).rejects.toMatchObject({ driverError: { code: '23503' } });
        await expect(
          restored.query(`INSERT INTO resultados (estudiante, "testId", "testNombre", respuestas, "attemptId")
          VALUES ('Sintético', 999, 'Prueba', '{}', '00000000-0000-4000-8000-000000000001')`),
        ).rejects.toMatchObject({ driverError: { code: '23503' } });
      } finally {
        await restored.destroy();
      }
    },
  );
});
