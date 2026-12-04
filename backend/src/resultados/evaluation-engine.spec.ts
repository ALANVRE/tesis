import { calculateResult, prepareCatalog } from './evaluation-engine';

const chasideLetters = ['C', 'H', 'A', 'S', 'I', 'D', 'E'];
const ghqAreas = [
  'psicosomaticos',
  'ansiedad',
  'disfuncion_social',
  'depresion',
];
const chaside = chasideLetters.flatMap((area, group) =>
  Array.from({ length: 14 }, (_, index) => {
    const id = group * 14 + index + 1;
    return {
      testId: 1,
      id,
      orden: id,
      texto: `Ítem sintético ${id}`,
      area,
      tipo: index < 6 ? 'Interes' : 'Aptitud',
      opciones: ['Sí', 'No'],
    };
  }),
);
const ghq = ghqAreas.flatMap((area, group) =>
  Array.from({ length: 7 }, (_, index) => {
    const id = group * 7 + index + 101;
    return {
      testId: 2,
      id,
      orden: id,
      texto: `Ítem sintético ${id}`,
      area,
      tipo: 'GHQ28',
      opciones: ['Opción A', 'Opción B', 'Opción C', 'Opción D'],
    };
  }),
);
const responses = (
  questions: typeof chaside,
  select: (question: (typeof chaside)[number]) => string,
): Record<string, string> =>
  Object.fromEntries(
    questions.map((question) => [question.id, select(question)]),
  );

describe('CHASIDE', () => {
  const catalog = prepareCatalog(1, 'CHASIDE', chaside);

  it.each([
    ['No', 0, 0, 0],
    ['Sí', 6, 8, 14],
  ])(
    'scores all %s and preserves the area order when tied',
    (answer, interest, aptitude, total) => {
      const scores = calculateResult(
        catalog,
        catalog.version,
        responses(chaside, () => answer),
      );
      expect(scores).toEqual(
        chasideLetters.map((letra) => ({
          letra,
          areaNombre: expect.any(String) as string,
          puntosInteres: interest,
          puntosAptitud: aptitude,
          puntuacionTotal: total,
        })),
      );
    },
  );

  it('adds one point to the right subtype, sorts totals and keeps partial ties stable', () => {
    const yes = new Set([1, 7, 8, 15, 29, 35, 43]);
    const result = calculateResult(
      catalog,
      catalog.version,
      responses(chaside, ({ id }) => (yes.has(id) ? 'Sí' : 'No')),
    );
    if (!Array.isArray(result)) throw new Error('Expected CHASIDE');
    expect(
      result.map((a) => [
        a.letra,
        a.puntosInteres,
        a.puntosAptitud,
        a.puntuacionTotal,
      ]),
    ).toEqual([
      ['C', 1, 2, 3],
      ['A', 1, 1, 2],
      ['H', 1, 0, 1],
      ['S', 1, 0, 1],
      ['I', 0, 0, 0],
      ['D', 0, 0, 0],
      ['E', 0, 0, 0],
    ]);
  });

  it('rejects an unsupported classification or an invalid option set', () => {
    expect(() =>
      prepareCatalog(1, 'CHASIDE', [
        { ...chaside[0], tipo: 'Otro' },
        ...chaside.slice(1),
      ]),
    ).toThrow();
    expect(() =>
      prepareCatalog(1, 'CHASIDE', [
        { ...chaside[0], opciones: ['Sí', 'Tal vez'] },
        ...chaside.slice(1),
      ]),
    ).toThrow();
  });
});

describe('GHQ-28', () => {
  const catalog = prepareCatalog(2, 'GHQ28', ghq);

  it.each([
    ['Opción A', 0, 0],
    ['Opción B', 0, 0],
    ['Opción C', 7, 28],
    ['Opción D', 7, 28],
  ])(
    'scores %s by position and bounds the subtotal and total',
    (answer, subtotal, total) => {
      expect(
        calculateResult(
          catalog,
          catalog.version,
          responses(ghq, () => answer),
        ),
      ).toEqual({
        psicosomaticos: subtotal,
        ansiedad: subtotal,
        disfuncionSocial: subtotal,
        depresion: subtotal,
        total,
      });
    },
  );

  it('calculates independent subtotals for mixed responses', () => {
    const positive = new Set([101, 102, 107, 108, 128]);
    expect(
      calculateResult(
        catalog,
        catalog.version,
        responses(ghq, ({ id }) =>
          positive.has(id) ? 'Opción D' : 'Opción B',
        ),
      ),
    ).toEqual({
      psicosomaticos: 3,
      ansiedad: 1,
      disfuncionSocial: 0,
      depresion: 1,
      total: 5,
    });
  });

  it('rejects a dimension with eight items and a catalog with ambiguous or missing options', () => {
    expect(() =>
      prepareCatalog(2, 'GHQ28', [
        { ...ghq[0], area: 'ansiedad' },
        ...ghq.slice(1),
      ]),
    ).toThrow();
    expect(() =>
      prepareCatalog(2, 'GHQ28', [
        { ...ghq[0], opciones: ['A', 'A', 'C', 'D'] },
        ...ghq.slice(1),
      ]),
    ).toThrow();
    expect(() =>
      prepareCatalog(2, 'GHQ28', [
        { ...ghq[0], opciones: ['A', 'B', 'C'] },
        ...ghq.slice(1),
      ]),
    ).toThrow();
  });
});

describe.each([
  ['CHASIDE', 1, chaside],
  ['GHQ28', 2, ghq],
] as const)('%s catalog and responses', (type, testId, questions) => {
  const catalog = prepareCatalog(testId, type, questions);
  const first = questions[0];
  const answers = responses(questions, ({ opciones }) => opciones[0]);

  it('rejects omissions, foreign IDs and invalid answers', () => {
    const partial = { ...answers };
    delete partial[first.id];
    expect(() => calculateResult(catalog, catalog.version, partial)).toThrow(
      'todas las preguntas',
    );
    expect(() =>
      calculateResult(catalog, catalog.version, {
        ...partial,
        9999: first.opciones[0],
      }),
    ).toThrow('inválida');
    expect(() =>
      calculateResult(catalog, catalog.version, {
        ...answers,
        [first.id]: null,
      }),
    ).toThrow('inválida');
    expect(() =>
      calculateResult(catalog, catalog.version, {
        ...answers,
        [first.id]: 'Inexistente',
      }),
    ).toThrow('inválida');
  });

  it('rejects incomplete, duplicate or foreign items and unsupported instruments', () => {
    expect(() => prepareCatalog(testId, type, questions.slice(1))).toThrow();
    expect(() =>
      prepareCatalog(testId, type, [questions[1], ...questions.slice(1)]),
    ).toThrow();
    expect(() =>
      prepareCatalog(testId, type, [
        { ...first, testId: 999 },
        ...questions.slice(1),
      ]),
    ).toThrow();
    expect(() =>
      prepareCatalog(testId, type, [
        { ...first, texto: questions[1].texto },
        ...questions.slice(1),
      ]),
    ).toThrow();
    expect(() => prepareCatalog(testId, 'UNKNOWN', questions)).toThrow();
  });

  it('binds scoring to the exact snapshot and ordered options shown to the student', () => {
    expect(prepareCatalog(testId, type, [...questions].reverse()).version).toBe(
      catalog.version,
    );
    const edited = prepareCatalog(testId, type, [
      { ...first, opciones: [...first.opciones].reverse() },
      ...questions.slice(1),
    ]);
    expect(edited.version).not.toBe(catalog.version);
    expect(() => calculateResult(edited, catalog.version, answers)).toThrow(
      'Las preguntas cambiaron',
    );
  });
});
