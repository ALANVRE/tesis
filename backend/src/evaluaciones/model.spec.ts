import { randomUUID } from 'node:crypto';
import { customScore, validateCustomAnswers, validateDraft } from './model';
import type { CustomDraft } from './model';

function fixture(): CustomDraft {
  return {
    name: 'Sintético',
    description: '',
    instructions: '',
    category: '',
    scored: true,
    durationMinutes: null,
    questions: [
      {
        id: randomUUID(),
        text: 'Múltiple',
        help: '',
        kind: 'multiple',
        required: true,
        options: [3, 5, 7].map((points) => ({
          id: randomUUID(),
          label: String(points),
          points,
        })),
        maxSelection: 2,
        maxLength: null,
      },
      {
        id: randomUUID(),
        text: 'Abierta',
        help: '',
        kind: 'abierta',
        required: false,
        options: [],
        maxSelection: null,
        maxLength: 10,
      },
    ],
  };
}

describe('evaluaciones personalizadas', () => {
  it('ordena una selección múltiple por el catálogo y suma solo las elegidas', () => {
    const draft = validateDraft(fixture(), true);
    const [q] = draft.questions;
    const answers = validateCustomAnswers(
      draft.questions,
      { [q.id]: [q.options[2].id, q.options[0].id] },
      true,
    );
    expect(answers[q.id]).toEqual([q.options[0].id, q.options[2].id]);
    expect(customScore(draft, answers)).toEqual({
      puntuado: true,
      obtenido: 10,
      maximo: 12,
    });
  });

  it('no asume puntaje para texto libre o un instrumento no puntuado', () => {
    const draft = fixture();
    const q = draft.questions[1];
    const answers = validateCustomAnswers(draft.questions, {
      [q.id]: 'Sintético',
    });
    expect(customScore({ ...draft, scored: false }, answers)).toEqual({
      puntuado: false,
      obtenido: null,
      maximo: null,
    });
    expect(customScore(draft, answers).obtenido).toBe(0);
  });

  it('rechaza respuestas desconocidas, selección repetida y una entrega incompleta', () => {
    const draft = fixture();
    const [q] = draft.questions;
    expect(() =>
      validateCustomAnswers(draft.questions, { intrusa: 'x' }),
    ).toThrow('campo no admitido');
    expect(() =>
      validateCustomAnswers(draft.questions, {
        [q.id]: [q.options[0].id, q.options[0].id],
      }),
    ).toThrow('Selección múltiple');
    expect(() => validateCustomAnswers(draft.questions, {}, true)).toThrow(
      'preguntas obligatorias',
    );
    expect(() =>
      validateCustomAnswers(draft.questions, {
        [draft.questions[1].id]: 'x'.repeat(11),
      }),
    ).toThrow('demasiado largo');
  });

  it('rechaza identificadores duplicados, opciones manipuladas y campos de estado', () => {
    const draft = fixture();
    expect(() => validateDraft({ ...draft, tipo: 'CHASIDE' })).toThrow(
      'campo no admitido',
    );
    expect(() =>
      validateDraft({
        ...draft,
        questions: [draft.questions[0], draft.questions[0]],
      }),
    ).toThrow('pregunta duplicado');
    draft.questions[0].options[0].points = -1;
    expect(() => validateDraft(draft)).toThrow('fuera del rango');
  });
});
