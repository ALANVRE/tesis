import contract from './schema-contract.pg17.json';
import editions from './questionnaire-schema.pg17.json';
import {
  assertLegacyRelations,
  checkDatabaseSchema,
} from './schema-compatibility';

describe('schema compatibility diagnostics', () => {
  const initial = { name: 'Baseline1760000000000', timestamp: '1760000000000' };
  const final = {
    name: 'EvaluationAttempts1760000001000',
    timestamp: '1760000001000',
  };

  function db(tables: object, history: object[] = [], schema = 'public') {
    return {
      query: jest
        .fn()
        .mockResolvedValueOnce([{ schema, tables }])
        .mockResolvedValueOnce(history),
    };
  }

  it('recognizes an unmigrated schema from structure, not relation names alone', async () => {
    await expect(checkDatabaseSchema(db(contract.legacy))).resolves.toBe(
      'heredado',
    );
    const incomplete = {
      ...contract.legacy,
      users: { ...contract.legacy.users, columns: [] },
    };
    await expect(checkDatabaseSchema(db(incomplete))).rejects.toThrow(
      'Falta users.id',
    );
  });

  it('requires the complete ordered history as well as the new tables', async () => {
    const tables = { ...contract.legacy, ...contract.changes };
    await expect(
      checkDatabaseSchema(db(tables, [initial, final])),
    ).resolves.toBe('fase4');
    const publication = {
      name: 'QuestionnairePublications1760000002000',
      timestamp: '1760000002000',
    };
    await expect(
      checkDatabaseSchema(
        db({ ...tables, ...editions }, [initial, final, publication]),
      ),
    ).resolves.toBe('listo');
    await expect(
      checkDatabaseSchema(db(tables, [final, initial])),
    ).rejects.toThrow('desordenadas');
    await expect(checkDatabaseSchema(db(tables, [initial]))).rejects.toThrow(
      'fuera del esquema esperado',
    );
  });

  it('allows a checked-in baseline marker without opening the application', async () => {
    const tables = {
      ...contract.legacy,
      migrations: contract.changes.migrations,
    };
    await expect(checkDatabaseSchema(db(tables, [initial]))).resolves.toBe(
      'heredado',
    );
  });

  it('rejects a wrong schema and a look-alike relation name', async () => {
    await expect(checkDatabaseSchema(db({}, [], 'otro'))).rejects.toThrow(
      'debe ser public',
    );
    await expect(
      checkDatabaseSchema(
        db({
          ...contract.legacy,
          Results: contract.legacy.resultados,
          Resultados: contract.legacy.resultados,
        }),
      ),
    ).rejects.toThrow('diferencias de nombre');
  });

  it('rejects a table with a mismatched sequence default', async () => {
    const users = {
      ...contract.legacy.users,
      columns: contract.legacy.users.columns.map((column) =>
        column.name === 'id'
          ? { ...column, default: 'incompatible sequence' }
          : column,
      ),
    };
    await expect(
      checkDatabaseSchema(db({ ...contract.legacy, users })),
    ).rejects.toThrow('users.id');
  });

  it('reports counts without including individual records', async () => {
    const query = jest.fn().mockResolvedValueOnce([
      { issue: 'preguntas con cuestionario inexistente', total: '2' },
      { issue: 'asignaciones duplicadas', total: '0' },
    ]);
    await expect(assertLegacyRelations({ query })).rejects.toThrow(
      'Relaciones heredadas incompatibles. preguntas con cuestionario inexistente: 2',
    );
  });
});
