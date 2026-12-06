import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Pregunta } from './entities/pregunta.entity';
import { PreguntasService } from './preguntas.service';

describe('PreguntasService', () => {
  const insert = {
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    returning: jest.fn().mockReturnThis(),
    execute: jest.fn(),
  };
  const repository = {
    countBy: jest.fn(),
    count: jest.fn(),
    createQueryBuilder: jest.fn(() => insert),
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };
  const question = { id: 3, testId: 2, orden: 1 };
  let service: PreguntasService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        PreguntasService,
        { provide: getRepositoryToken(Pregunta), useValue: repository },
      ],
    }).compile();
    service = module.get(PreguntasService);
  });

  beforeEach(() => jest.clearAllMocks());

  it('uses insert and keeps an explicit order of zero', async () => {
    const input = {
      testId: 2,
      texto: 'Pregunta',
      opciones: ['Sí', 'No'],
      area: 'General',
      tipo: 'General',
      orden: 0,
    };
    insert.execute.mockResolvedValueOnce({ raw: [{ ...input, id: 3 }] });
    await expect(service.create(input)).resolves.toEqual({ ...input, id: 3 });
    expect(insert.values).toHaveBeenCalledWith(
      expect.objectContaining({ orden: 0 }),
    );
    expect(repository.countBy).not.toHaveBeenCalled();
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('uses the questionnaire count when order is not supplied', async () => {
    repository.countBy.mockResolvedValueOnce(4);
    insert.execute.mockResolvedValueOnce({ raw: [question] });
    await service.create({
      testId: 2,
      texto: 'Pregunta',
      opciones: ['Sí', 'No'],
      area: 'General',
      tipo: 'General',
    });
    expect(repository.countBy).toHaveBeenCalledWith({ testId: 2 });
    expect(insert.values).toHaveBeenCalledWith(
      expect.objectContaining({ orden: 4 }),
    );
  });

  it('preserves stable ordering when compacting remaining questions after removal', async () => {
    repository.findOne.mockResolvedValueOnce(question);
    repository.find.mockResolvedValueOnce([
      { id: 4, orden: 2 },
      { id: 5, orden: 4 },
    ]);
    await expect(service.remove(3)).resolves.toEqual({ deleted: true });
    expect(repository.remove).toHaveBeenCalledWith(question);
    expect(repository.find).toHaveBeenCalledWith({
      where: { testId: 2 },
      order: { orden: 'ASC', id: 'ASC' },
    });
    expect(repository.save).toHaveBeenCalledWith([
      { id: 4, orden: 0 },
      { id: 5, orden: 1 },
    ]);
  });

  it('returns 404 for a missing question and does not remove it', async () => {
    repository.findOne.mockResolvedValueOnce(null);
    await expect(service.remove(3)).rejects.toMatchObject({ status: 404 });
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('moves a question one position up within the same questionnaire', async () => {
    repository.findOne
      .mockResolvedValueOnce({ ...question })
      .mockResolvedValueOnce({ id: 4, testId: 2, orden: 0 });
    await expect(service.moveUp(3)).resolves.toEqual({ ...question, orden: 0 });
    expect(repository.findOne).toHaveBeenLastCalledWith({
      where: { testId: 2, orden: 0 },
    });
    expect(repository.save).toHaveBeenCalledWith([
      { ...question, orden: 0 },
      { id: 4, testId: 2, orden: 1 },
    ]);
  });

  it('does not write when the question is already last or its next neighbor is missing', async () => {
    repository.findOne
      .mockResolvedValueOnce({ ...question })
      .mockResolvedValueOnce({ ...question })
      .mockResolvedValueOnce(null);
    repository.count.mockResolvedValueOnce(2).mockResolvedValueOnce(3);
    await expect(service.moveDown(3)).resolves.toEqual(question);
    await expect(service.moveDown(3)).resolves.toEqual(question);
    expect(repository.save).not.toHaveBeenCalled();
  });
});
