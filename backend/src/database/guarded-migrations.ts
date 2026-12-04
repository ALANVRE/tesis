import { DataSource, MigrationExecutor } from 'typeorm';
import {
  assertLegacyRelations,
  checkDatabaseSchema,
  SchemaCompatibilityError,
} from './schema-compatibility';

export async function verifyMigrationSource(source: DataSource) {
  return source.transaction('REPEATABLE READ', async (manager) => {
    await manager.query('SET TRANSACTION READ ONLY');
    const state = await checkDatabaseSchema(manager);
    if (state === 'heredado') await assertLegacyRelations(manager);
    return state;
  });
}

export async function migrateDatabase(source: DataSource) {
  const runner = source.createQueryRunner();
  try {
    await runner.startTransaction();
    // Serialize this command without creating a migration-history table before preflight.
    await runner.query('SELECT pg_advisory_xact_lock(1760000000)');
    const state = await checkDatabaseSchema(runner);
    if (state === 'listo') {
      await runner.commitTransaction();
      return [];
    }
    if (state === 'heredado') {
      await runner.query(`
        LOCK TABLE public.grupos, public.users, public.tests, public.preguntas,
          public.test_assignments, public.resultados IN SHARE ROW EXCLUSIVE MODE
      `);
      await assertLegacyRelations(runner);
    }

    const executor = new MigrationExecutor(source, runner);
    executor.transaction = 'all';
    const applied = await executor.executePendingMigrations();
    if ((await checkDatabaseSchema(runner)) !== 'listo') {
      throw new SchemaCompatibilityError(
        'La migración no produjo el esquema requerido.',
      );
    }
    await runner.commitTransaction();
    return applied;
  } catch (error) {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    throw error;
  } finally {
    await runner.release();
  }
}
