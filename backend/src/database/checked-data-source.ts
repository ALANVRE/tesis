import { DataSource, type DataSourceOptions } from 'typeorm';
import {
  checkDatabaseSchema,
  SchemaCompatibilityError,
} from './schema-compatibility';

export async function openCheckedDataSource(
  options?: DataSourceOptions,
): Promise<DataSource> {
  if (!options) throw new Error('Falta la configuración de PostgreSQL.');
  const source = new DataSource(options);
  try {
    await source.initialize();
    if ((await checkDatabaseSchema(source.manager)) !== 'listo') {
      throw new SchemaCompatibilityError(
        'PostgreSQL tiene migraciones pendientes. Verifica el esquema y migra explícitamente antes de iniciar el backend.',
      );
    }
    return source;
  } catch (error) {
    if (source.isInitialized) await source.destroy().catch(() => {});
    if (error instanceof SchemaCompatibilityError) throw error;
    throw new Error('No se pudo conectar a PostgreSQL o leer el esquema.');
  }
}
