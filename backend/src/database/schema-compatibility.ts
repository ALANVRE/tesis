import workflowContract from './workflow-schema.pg17.json';
import type { EntityManager, QueryRunner } from 'typeorm';
import contract from './schema-contract.pg17.json';
import questionnaireContract from './questionnaire-schema.pg17.json';
import { inspectSchema } from './schema-inspection';
import type { SchemaShape, TableShape } from './schema-inspection';
import { phase6Indexes } from './migrations/1760000003000-performance-indexes';

type Reader = Pick<EntityManager, 'query'> | Pick<QueryRunner, 'query'>;
export type SchemaState =
  | 'vacio'
  | 'heredado'
  | 'fase4'
  | 'fase5'
  | 'fase6'
  | 'listo';

const baseline = { name: 'Baseline1760000000000', timestamp: '1760000000000' };
const attempts = {
  name: 'EvaluationAttempts1760000001000',
  timestamp: '1760000001000',
};
const legacy: SchemaShape = contract.legacy;
const phase4: SchemaShape = { ...legacy, ...contract.changes };
const current: SchemaShape = { ...phase4, ...questionnaireContract };
const publications = {
  name: 'QuestionnairePublications1760000002000',
  timestamp: '1760000002000',
};
const performance = {
  name: 'PerformanceIndexes1760000003000',
  timestamp: '1760000003000',
};
const latest: SchemaShape = { ...current, ...workflowContract };
const workflow = {
  name: 'QuestionnaireWorkflow1760000004000',
  timestamp: '1760000004000',
};
const knownTables = new Set(
  Object.keys(latest).map((name) => name.toLowerCase()),
);
// PostgreSQL 17.12 can move this binary varchar-to-text array cast onto its
// two elements when re-parsing the pg_dump definition.
const catalogInstrumentCheck =
  "CHECK (((instrumento)::text = ANY ((ARRAY['CHASIDE'::character varying, 'GHQ28'::character varying])::text[])))";
const restoredCatalogInstrumentCheck =
  "CHECK (((instrumento)::text = ANY (ARRAY[('CHASIDE'::character varying)::text, ('GHQ28'::character varying)::text])))";

export class SchemaCompatibilityError extends Error {}

function isSame(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function describeDifference(
  name: string,
  actual: TableShape | undefined,
  expected: TableShape,
): string[] {
  if (!actual || actual.kind !== expected.kind)
    return [`Falta la tabla válida public.${name}`];
  const actualColumns = new Map(
    actual.columns.map((column) => [column.name, column]),
  );
  const differences: string[] = [];
  for (const column of expected.columns) {
    const observed = actualColumns.get(column.name);
    if (!observed) differences.push(`Falta ${name}.${column.name}`);
    else if (!isSame(observed, column)) {
      differences.push(
        `Columna incompatible ${name}.${column.name} (tipo, nulabilidad, valor por defecto o secuencia)`,
      );
    }
    actualColumns.delete(column.name);
  }
  if (actualColumns.size > 0)
    differences.push(`Columnas adicionales en ${name}`);
  const constraints =
    name === 'evaluation_catalogs'
      ? actual.constraints.map((constraint) =>
          constraint.definition === restoredCatalogInstrumentCheck
            ? { ...constraint, definition: catalogInstrumentCheck }
            : constraint,
        )
      : actual.constraints;
  // PostgreSQL ordena las definiciones según la colación de cada base.
  const actualConstraints = constraints
    .map((item) => JSON.stringify(item))
    .sort();
  const expectedConstraints = expected.constraints
    .map((item) => JSON.stringify(item))
    .sort();
  if (!isSame(actualConstraints, expectedConstraints))
    differences.push(`Restricciones incompatibles en ${name}`);
  if (!isSame(actual.triggers, expected.triggers))
    differences.push(`Disparadores incompatibles en ${name}`);
  return differences;
}

export async function checkDatabaseSchema(
  reader: Reader,
): Promise<SchemaState> {
  const { schema, tables } = await inspectSchema(reader);
  if (schema !== 'public')
    throw new SchemaCompatibilityError(
      'El esquema activo de PostgreSQL debe ser public.',
    );

  const hasHistory = Object.hasOwn(tables, 'migrations');
  if (hasHistory) {
    const problems = describeDifference(
      'migrations',
      tables.migrations,
      current.migrations,
    );
    if (problems.length)
      throw new SchemaCompatibilityError(problems.join('. '));
  }
  const history = hasHistory
    ? ((await reader.query(
        'SELECT name, timestamp::text AS timestamp FROM public.migrations ORDER BY id',
      )) as Array<typeof baseline>)
    : [];
  const phase6History = [baseline, attempts, publications, performance];
  const allApplied = isSame(history, [...phase6History, workflow]);
  const phase6Applied = isSame(history, phase6History);
  const phase5Applied = isSame(history, [baseline, attempts, publications]);
  const phase4Applied = isSame(history, [baseline, attempts]);
  if (
    !allApplied &&
    !phase6Applied &&
    !phase5Applied &&
    !phase4Applied &&
    !isSame(history, []) &&
    !isSame(history, [baseline])
  ) {
    throw new SchemaCompatibilityError(
      'El historial de migraciones contiene entradas inesperadas o desordenadas.',
    );
  }

  const relevant = Object.keys(tables).filter((name) => name !== 'migrations');
  if (relevant.length === 0 && history.length === 0) return 'vacio';

  const expected = allApplied
    ? latest
    : phase6Applied || phase5Applied
      ? current
      : phase4Applied
        ? phase4
        : legacy;
  const problems = Object.entries(expected).flatMap(([name, shape]) =>
    describeDifference(name, tables[name], shape),
  );
  if (
    relevant.some(
      (name) =>
        knownTables.has(name.toLowerCase()) && !Object.hasOwn(expected, name),
    )
  ) {
    problems.push(
      'Hay tablas de la aplicación fuera del esquema esperado o con diferencias de nombre',
    );
  }
  if (problems.length)
    throw new SchemaCompatibilityError(
      `Esquema incompatible. ${problems.join('. ')}`,
    );
  if (allApplied || phase6Applied) {
    await checkPerformanceIndexes(reader, allApplied);
    return allApplied ? 'listo' : 'fase6';
  }
  return phase5Applied ? 'fase5' : phase4Applied ? 'fase4' : 'heredado';
}

async function checkPerformanceIndexes(
  reader: Reader,
  withWorkflow: boolean,
): Promise<void> {
  const definitions: Record<string, string> = { ...phase6Indexes };
  if (withWorkflow)
    Object.assign(definitions, {
      ix_eval_retry_open:
        'CREATE UNIQUE INDEX ix_eval_retry_open ON public.evaluation_retry_authorizations USING btree ("studentId", "testId") WHERE ("consumidoPor" IS NULL)',
      ix_eval_attempt_owner:
        'CREATE INDEX ix_eval_attempt_owner ON public.evaluation_attempts USING btree ("studentId", "testId")',
    });
  const names = Object.keys(definitions);
  const rows = (await reader.query(
    `SELECT c.relname AS name, pg_get_indexdef(c.oid) AS definition
    FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
    WHERE c.relnamespace = 'public'::regnamespace AND c.relname = ANY($1::text[])
      AND i.indisvalid AND i.indisready`,
    [names],
  )) as Array<{ name: string; definition: string }>;
  const observed = new Map(rows.map((row) => [row.name, row.definition]));
  const mismatches = names.filter(
    (name) => observed.get(name) !== definitions[name],
  );
  if (mismatches.length) {
    throw new SchemaCompatibilityError(
      `Índices de rendimiento incompatibles: ${mismatches.join(', ')}`,
    );
  }
}

/** Relationships without declarative constraints in the legacy schema. Gets counts, not records. */
export async function assertLegacyRelations(reader: Reader): Promise<void> {
  const rows = (await reader.query(`
    SELECT 'usuarios con grupo inexistente' AS issue, count(*)::text AS total
      FROM public.users u LEFT JOIN public.grupos g ON g.id = u."grupoId"
      WHERE u."grupoId" IS NOT NULL AND g.id IS NULL
    UNION ALL
    SELECT 'preguntas con cuestionario inexistente', count(*)::text
      FROM public.preguntas p LEFT JOIN public.tests t ON t.id = p."testId" WHERE t.id IS NULL
    UNION ALL
    SELECT 'asignaciones sin destinatario válido', count(*)::text
      FROM public.test_assignments a LEFT JOIN public.users u ON u.id = a."estudianteId"
      WHERE (a."estudianteId" IS NULL) = (a."grupoId" IS NULL)
         OR (a."estudianteId" IS NOT NULL AND u.rol IS DISTINCT FROM 'student')
    UNION ALL
    SELECT 'asignaciones duplicadas', count(*)::text
      FROM (
        SELECT a."testId", a."grupoId", a."estudianteId" FROM public.test_assignments a
        GROUP BY 1, 2, 3 HAVING count(*) > 1
      ) duplicates
  `)) as Array<{ issue: string; total: string }>;
  const problems = rows.filter(({ total }) => total !== '0');
  if (problems.length) {
    throw new SchemaCompatibilityError(
      'Relaciones heredadas incompatibles. ' +
        problems.map(({ issue, total }) => `${issue}: ${total}`).join('. '),
    );
  }
}
