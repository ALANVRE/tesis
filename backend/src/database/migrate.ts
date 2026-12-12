import { DataSource } from 'typeorm';
import { databaseOptions } from './database-options';
import { migrateDatabase, verifyMigrationSource } from './guarded-migrations';
import { SchemaCompatibilityError } from './schema-compatibility';

async function migrate() {
  const [mode, ...extra] = process.argv.slice(2);
  if (extra.length || (mode !== undefined && mode !== '--check')) {
    console.error('Uso: node dist/database/migrate.js [--check]');
    process.exitCode = 1;
    return;
  }
  for (const key of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']) {
    if (!process.env[key]?.trim()) {
      console.error(`Falta la variable ${key}`);
      process.exitCode = 1;
      return;
    }
  }

  const source = new DataSource(databaseOptions());
  try {
    await source.initialize();
    if (mode === '--check') {
      const state = await verifyMigrationSource(source);
      const messages = {
        vacio: 'Base vacía compatible. Hay migraciones pendientes.',
        heredado: 'Esquema heredado compatible. Hay migraciones pendientes.',
        fase4: 'Esquema de la Fase 4 compatible. Hay migraciones pendientes.',
        fase5: 'Esquema de la Fase 5 compatible. Hay migraciones pendientes.',
        fase6: 'Esquema de la Fase 6 compatible. Hay migraciones pendientes.',
        listo: 'Esquema compatible. Sin migraciones pendientes.',
      };
      console.log(messages[state]);
      return;
    }
    const applied = await migrateDatabase(source);
    console.log(
      applied.length
        ? applied.map(({ name }) => name).join('\n')
        : 'Sin migraciones pendientes',
    );
  } catch (error) {
    console.error(
      error instanceof SchemaCompatibilityError
        ? error.message
        : 'No se pudo verificar o migrar PostgreSQL.',
    );
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

void migrate();
