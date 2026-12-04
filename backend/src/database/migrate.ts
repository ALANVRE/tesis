import { DataSource } from 'typeorm';
import { databaseOptions } from './database-options';

async function migrate() {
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
    const applied = await source.runMigrations({ transaction: 'all' });
    console.log(
      applied.length
        ? applied.map(({ name }) => name).join('\n')
        : 'Sin migraciones pendientes',
    );
  } catch {
    console.error('No se pudieron aplicar las migraciones.');
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

void migrate();
