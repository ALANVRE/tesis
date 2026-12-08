import type { DraftContentDto } from './dto/questionnaire-draft.dto';
import { Test as NestTest } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { Test } from './entities/test.entity';
import { QuestionnaireDraft } from './entities/questionnaire-revision.entity';
import {
  publicationIssues,
  QuestionnaireRevisionsService,
} from './questionnaire-revisions.service';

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

describe('QuestionnaireRevisionsService validation', () => {
  const test = {
    id: 3,
    tipo: 'CHASIDE',
    versionPublicada: 2,
    nombre: 'Cuestionario',
    descripcion: '',
    instrucciones: null,
    activo: true,
  };
  const question = {
    id: 4,
    texto: 'Pregunta sintética',
    area: 'C',
    tipo: 'Interes',
    opciones: ['Sí', 'No'],
  };
  const content: DraftContentDto = {
    nombre: test.nombre,
    descripcion: test.descripcion,
    instrucciones: '',
    activo: test.activo,
    preguntas: [question],
  };
  const revision = '67f52062-ce00-4dd1-9dd6-f348ff73405b';
  const draft = { revision, baseVersion: 2, contenido: content };
  const manager = {
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    find: jest.fn(),
    query: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const database = {
    transaction: jest.fn((work: (tx: typeof manager) => Promise<unknown>) =>
      work(manager),
    ),
  };
  let service: QuestionnaireRevisionsService;

  beforeAll(async () => {
    const module = await NestTest.createTestingModule({
      providers: [
        QuestionnaireRevisionsService,
        { provide: DataSource, useValue: database },
      ],
    }).compile();
    service = module.get(QuestionnaireRevisionsService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOne.mockResolvedValue(test);
    manager.findOneBy.mockResolvedValue(draft);
    manager.find.mockResolvedValue([question]);
    manager.query.mockResolvedValue([]);
  });

  it('does not overwrite a draft based on a previous publication', async () => {
    manager.findOneBy.mockResolvedValueOnce({ ...draft, baseVersion: 1 });
    await expect(
      service.save(3, { revision, contenido: content }, 7),
    ).rejects.toMatchObject({ status: 409 });
    expect(manager.findOne).toHaveBeenCalledWith(Test, {
      where: { id: 3 },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.update).not.toHaveBeenCalled();
  });

  it.each([
    [[{ ...question, area: 'otra' }], 'área y la clasificación'],
    [[question, question], 'referencias deben'],
    [[{ ...question, id: 999 }], 'referencias deben'],
    [[{ ...question, opciones: ['Sí', ' Sí '] }], 'opciones distintas'],
  ] satisfies Array<[typeof content.preguntas, string]>)(
    'rejects malformed draft questions before updating',
    async (preguntas, message) => {
      await expect(
        service.save(3, { revision, contenido: { ...content, preguntas } }, 7),
      ).rejects.toThrow(message);
      expect(manager.update).not.toHaveBeenCalled();
    },
  );

  it('updates only the draft when changing administrative metadata', async () => {
    const contenido = { ...content, instrucciones: 'Lee las instrucciones' };
    await expect(
      service.save(3, { revision, contenido }, 7),
    ).resolves.toMatchObject({
      current: content,
      history: [],
    });
    expect(manager.update).toHaveBeenCalledTimes(1);
    expect(manager.update).toHaveBeenCalledWith(
      QuestionnaireDraft,
      { testId: 3 },
      expect.objectContaining({ contenido, actualizadoPor: 7 }),
    );
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('does not publish structural edits or create a version without changes', async () => {
    manager.findOneBy.mockResolvedValueOnce({
      ...draft,
      contenido: { ...content, preguntas: [] },
    });
    await expect(service.publish(3, revision, 7)).rejects.toMatchObject({
      status: 409,
    });
    await expect(service.publish(3, revision, 7)).rejects.toThrow(
      'no contiene cambios',
    );
    expect(manager.insert).not.toHaveBeenCalled();
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.delete).not.toHaveBeenCalled();
  });
});
