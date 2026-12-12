import { QuestionnaireWorkflow1760000004000 } from './migrations/1760000004000-questionnaire-workflow';
import { checkServerIdentity } from 'node:tls';
import type { ConnectionOptions } from 'node:tls';
import type { DataSourceOptions } from 'typeorm';
import { Baseline1760000000000 } from './migrations/1760000000000-baseline';
import { EvaluationAttempts1760000001000 } from './migrations/1760000001000-evaluation-attempts';

import { QuestionnairePublications1760000002000 } from './migrations/1760000002000-questionnaire-publications';
import { PerformanceIndexes1760000003000 } from './migrations/1760000003000-performance-indexes';

type PostgreSqlOptions = Extract<DataSourceOptions, { type: 'postgres' }>;

function databaseTls(): PostgreSqlOptions['ssl'] {
  const mode = process.env.DB_SSL_MODE ?? 'disable';
  const ca = process.env.DB_SSL_CA;
  if (mode === 'verify-full') {
    const host = process.env.DB_HOST;
    if (!host?.trim())
      throw new Error('Falta DB_HOST para verificar el certificado');
    const options = {
      rejectUnauthorized: true,
      checkServerIdentity: (_hostname, certificate) =>
        checkServerIdentity(host, certificate),
      ...(ca ? { ca } : {}),
    } satisfies Pick<
      ConnectionOptions,
      'rejectUnauthorized' | 'ca' | 'checkServerIdentity'
    >;
    return options;
  }
  if (mode !== 'disable' || ca) {
    throw new Error('Configura DB_SSL_MODE=verify-full para usar TLS o una CA');
  }
  return false;
}

export function databaseOptions(): PostgreSqlOptions {
  return {
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: databaseTls(),
    ...(process.env.DEMO_MODE === '1' ? { poolSize: 3 } : {}),
    migrations: [
      Baseline1760000000000,
      EvaluationAttempts1760000001000,
      QuestionnairePublications1760000002000,
      PerformanceIndexes1760000003000,
      QuestionnaireWorkflow1760000004000,
    ],
    synchronize: false,
    migrationsRun: false,
    installExtensions: false,
    logging: false,
  };
}
