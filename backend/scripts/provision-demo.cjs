#!/usr/bin/env node
const { hash } = require('bcrypt');
const { DataSource } = require('typeorm');
const { NestFactory } = require('@nestjs/core');
const { databaseOptions } = require('../dist/database/database-options');
const { verifyMigrationSource } = require('../dist/database/guarded-migrations');

function assertDemoTarget(env) {
  const directNeonHost = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech$/;
  if (
    env.CONFIRM_SYNTHETIC_DB !== 'tesis_demo' ||
    env.DB_NAME !== 'tesis_demo' ||
    !directNeonHost.test(env.DB_HOST ?? '') ||
    env.DB_HOST.split('.')[0].endsWith('-pooler') ||
    env.DB_SSL_MODE !== 'verify-full'
  ) {
    throw new Error('Selecciona explícitamente la base nueva tesis_demo de Neon con TLS verificado.');
  }
}

function assertSyntheticAccounts(env) {
  const email = /^[a-z][a-z0-9-]{0,30}@example\.test$/;
  const strong = (value) => value && value.length >= 24 && Buffer.byteLength(value) <= 72;
  if (
    !email.test(env.INITIAL_ADMIN_EMAIL ?? '') ||
    !email.test(env.DEMO_STUDENT_EMAIL ?? '') ||
    env.INITIAL_ADMIN_EMAIL === env.DEMO_STUDENT_EMAIL ||
    !strong(env.INITIAL_ADMIN_PASSWORD) ||
    !strong(env.DEMO_STUDENT_PASSWORD) ||
    env.INITIAL_ADMIN_PASSWORD === env.DEMO_STUDENT_PASSWORD
  ) {
    throw new Error('Proporciona dos cuentas ficticias distintas y claves independientes de 24 a 72 bytes.');
  }
}

async function provisionSyntheticFixture() {
  assertSyntheticAccounts(process.env);
  const source = new DataSource(databaseOptions());
  await source.initialize();
  try {
    if (await verifyMigrationSource(source) !== 'listo') throw new Error();
    await source.transaction(async (db) => {
      // Serialize fixture creation, including the administrator provisioned by Nest.
      await db.query('SELECT pg_advisory_xact_lock(1760000004)');
      const [{ blank }] = await db.query(
        `SELECT NOT EXISTS (SELECT 1 FROM users)
          AND NOT EXISTS (SELECT 1 FROM resultados)
          AND NOT EXISTS (SELECT 1 FROM test_assignments)
          AND NOT EXISTS (SELECT 1 FROM evaluation_attempts) AS blank`,
      );
      if (!blank) throw new Error();
      const { AppModule } = require('../dist/app.module');
      const app = await NestFactory.createApplicationContext(AppModule, {
        logger: false,
        abortOnError: false,
      });
      await app.close();
      const studentPassword = await hash(process.env.DEMO_STUDENT_PASSWORD, 12);
      const [{ adminCount }] = await db.query(
        'SELECT count(*)::int AS "adminCount" FROM users WHERE rol=$1 AND email=$2',
        ['admin', process.env.INITIAL_ADMIN_EMAIL],
      );
      const tests = await db.query(`
        SELECT t.id, t.tipo
        FROM tests t
        JOIN preguntas p ON p."testId" = t.id
        WHERE t.activo AND t.tipo IN ('CHASIDE', 'GHQ28')
        GROUP BY t.id
        HAVING count(*) = CASE WHEN t.tipo = 'CHASIDE' THEN 98 ELSE 28 END
      `);
      if (adminCount !== 1 || tests.length !== 2 || new Set(tests.map((t) => t.tipo)).size !== 2) {
        throw new Error();
      }
      const [{ id: groupId }] = await db.query(
        'INSERT INTO grupos (nombre) VALUES ($1) RETURNING id',
        ['Grupo sintético de demostración'],
      );
      const [{ id: studentId }] = await db.query(
        'INSERT INTO users (email, nombre, password, rol, "grupoId") VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [process.env.DEMO_STUDENT_EMAIL, 'Estudiante sintético', studentPassword, 'student', groupId],
      );
      await db.query(
        'INSERT INTO test_assignments ("testId", "grupoId") VALUES ($1, $2)',
        [tests.find((test) => test.tipo === 'CHASIDE').id, groupId],
      );
      await db.query(
        'INSERT INTO test_assignments ("testId", "estudianteId") VALUES ($1, $2)',
        [tests.find((test) => test.tipo === 'GHQ28').id, studentId],
      );
    });
  } finally {
    await source.destroy();
  }
}

module.exports = { provisionSyntheticFixture };

if (require.main === module) {
  (async () => {
    assertDemoTarget(process.env);
    await provisionSyntheticFixture();
    console.log('Preparación sintética completada. Comprueba ambas cuentas sin reutilizar claves.');
  })().catch(() => {
    console.error('Preparación detenida. Verifica el destino Neon sintético, TLS, migraciones y estado inicial. Si se creó el administrador antes del fallo, conserva la base y revisa su estado antes de repetir.');
    process.exitCode = 1;
  });
}
