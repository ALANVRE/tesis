import type { DraftContentDto } from './dto/questionnaire-draft.dto';
import { publicationIssues } from './questionnaire-revisions.service';

describe('Questionnaire publication policy', () => {
  const questions = [
    {
      id: 1,
      texto: 'Una pregunta.',
      area: 'C',
      tipo: 'Interes',
      opciones: ['Sí', 'No'],
    },
    {
      id: 2,
      texto: 'Otra pregunta.',
      area: 'A',
      tipo: 'Aptitud',
      opciones: ['Sí', 'No'],
    },
  ];
  const original: DraftContentDto = {
    nombre: 'Instrumento',
    descripcion: 'Original',
    instrucciones: '',
    activo: true,
    preguntas: questions,
  };

  it('accepts administrative fields and corrections limited to whitespace', () => {
    expect(
      publicationIssues(original, {
        ...original,
        nombre: 'Otro nombre',
        activo: false,
        preguntas: [
          { ...questions[0], texto: 'Una  pregunta. ' },
          questions[1],
        ],
      }),
    ).toEqual([]);
  });

  it('rejects additions and removals of questions', () => {
    expect(
      publicationIssues(original, {
        ...original,
        preguntas: questions.slice(0, 1),
      }),
    ).toHaveLength(1);
    expect(
      publicationIssues(original, {
        ...original,
        preguntas: [...questions, questions[0]],
      }),
    ).toHaveLength(1);
  });

  it('rejects order and classification changes', () => {
    expect(
      publicationIssues(original, {
        ...original,
        preguntas: [...questions].reverse(),
      }),
    ).toHaveLength(2);
    expect(
      publicationIssues(original, {
        ...original,
        preguntas: [
          { ...questions[0], area: 'S', tipo: 'Aptitud' },
          questions[1],
        ],
      }),
    ).toHaveLength(1);
  });

  it('rejects rewrites and changes to the order of the response options', () => {
    expect(
      publicationIssues(original, {
        ...original,
        preguntas: [{ ...questions[0], texto: '¿Otra cosa?' }, questions[1]],
      }),
    ).toHaveLength(1);
    expect(
      publicationIssues(original, {
        ...original,
        preguntas: [{ ...questions[0], opciones: ['No', 'Sí'] }, questions[1]],
      }),
    ).toHaveLength(1);
  });
});
