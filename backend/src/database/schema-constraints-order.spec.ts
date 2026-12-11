import { phase6Indexes } from './migrations/1760000003000-performance-indexes';
import questionnaireContract from './questionnaire-schema.pg17.json';
import { checkDatabaseSchema } from './schema-compatibility';
import contract from './schema-contract.pg17.json';
import type { TableShape } from './schema-inspection';

const current = {
  ...contract.legacy,
  ...contract.changes,
  ...questionnaireContract,
};

const history = [
  { name: 'Baseline1760000000000', timestamp: '1760000000000' },
  { name: 'EvaluationAttempts1760000001000', timestamp: '1760000001000' },
  {
    name: 'QuestionnairePublications1760000002000',
    timestamp: '1760000002000',
  },
  { name: 'PerformanceIndexes1760000003000', timestamp: '1760000003000' },
];

const indexes = Object.entries(phase6Indexes).map(([name, definition]) => ({
  name,
  definition,
}));

// Orden de pg_get_constraintdef reproducido con el proveedor builtin C.UTF-8.
const neonOrder = {
  evaluation_catalogs: [0, 2, 1, 3, 4],
  evaluation_attempts: [0, 1, 2, 3, 4, 5, 6],
  questionnaire_publications: [2, 0, 1, 3, 4, 5, 6],
} as const;

type CatalogTable = keyof typeof neonOrder;
type Constraints = TableShape['constraints'];

function observedConstraints(table: CatalogTable): Constraints {
  return neonOrder[table].map((index) => ({
    ...current[table].constraints[index],
  }));
}

function readerWithConstraints(table: CatalogTable, constraints: Constraints) {
  const tables = {
    ...current,
    [table]: { ...current[table], constraints },
  };
  return {
    query: jest
      .fn()
      .mockResolvedValueOnce([{ schema: 'public', tables }])
      .mockResolvedValueOnce(history)
      .mockResolvedValueOnce(indexes),
  };
}

const tables = Object.keys(neonOrder) as CatalogTable[];

describe('checkDatabaseSchema con el orden de C.UTF-8 builtin', () => {
  it.each(tables)('acepta las restricciones válidas de %s', async (table) => {
    const expectedOrder = structuredClone(current[table].constraints);
    const observed = observedConstraints(table);
    const databaseOrder = structuredClone(observed);
    await expect(
      checkDatabaseSchema(readerWithConstraints(table, observed)),
    ).resolves.toBe('listo');
    expect(current[table].constraints).toEqual(expectedOrder);
    expect(observed).toEqual(databaseOrder);
  });

  it('acepta a la vez el orden builtin y el CHECK equivalente de pg_restore', async () => {
    const observed = observedConstraints('evaluation_catalogs');
    observed[0].definition =
      "CHECK (((instrumento)::text = ANY (ARRAY[('CHASIDE'::character varying)::text, ('GHQ28'::character varying)::text])))";
    await expect(
      checkDatabaseSchema(
        readerWithConstraints('evaluation_catalogs', observed),
      ),
    ).resolves.toBe('listo');
  });

  describe.each(tables)('restricciones estrictas en %s', (table) => {
    const invalidOrders: Array<[string, (values: Constraints) => Constraints]> =
      [
        ['ausente', (values) => values.slice(1)],
        [
          'adicional',
          (values) => [...values, { definition: 'CHECK (true)', valid: true }],
        ],
        [
          'duplicada con la misma cantidad',
          (values) => [...values.slice(0, -1), values[0]],
        ],
        [
          'modificada',
          (values) => [
            { definition: 'CHECK (false)', valid: true },
            ...values.slice(1),
          ],
        ],
        [
          'no validada',
          (values) => [{ ...values[0], valid: false }, ...values.slice(1)],
        ],
      ];

    it.each(invalidOrders)('rechaza una restricción %s', async (_, change) => {
      await expect(
        checkDatabaseSchema(
          readerWithConstraints(table, change(observedConstraints(table))),
        ),
      ).rejects.toThrow('Restricciones incompatibles en ' + table);
    });
  });
});
