import type { DataSourceOptions } from 'typeorm';
import { Baseline1760000000000 } from './migrations/1760000000000-baseline';
import { EvaluationAttempts1760000001000 } from './migrations/1760000001000-evaluation-attempts';

import { QuestionnairePublications1760000002000 } from './migrations/1760000002000-questionnaire-publications';
import { PerformanceIndexes1760000003000 } from './migrations/1760000003000-performance-indexes';

type PostgreSqlOptions = Extract<DataSourceOptions, { type: 'postgres' }>;

export function databaseOptions(): PostgreSqlOptions {
  return {
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    migrations: [
      Baseline1760000000000,
      EvaluationAttempts1760000001000,
      QuestionnairePublications1760000002000,
      PerformanceIndexes1760000003000,
    ],
    synchronize: false,
    migrationsRun: false,
    installExtensions: false,
    logging: false,
  };
}
