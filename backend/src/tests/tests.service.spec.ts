import { NotFoundException } from '@nestjs/common';
import { Test as NestTest } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Pregunta } from '../preguntas/entities/pregunta.entity';
import { Test } from './entities/test.entity';
import { TestsService } from './tests.service';

describe('TestsService', () => {
  let service: TestsService;
  const tests = { query: jest.fn(), findOne: jest.fn(), save: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await NestTest.createTestingModule({
      providers: [
        TestsService,
        { provide: getRepositoryToken(Test), useValue: tests },
        { provide: getRepositoryToken(Pregunta), useValue: {} },
      ],
    }).compile();

    service = module.get(TestsService);
  });

  it('lists only active tests assigned to the student or their group', async () => {
    const activeTests = [{ id: 2, activo: true }];
    tests.query.mockResolvedValue(activeTests);
    await expect(service.findAvailable({ id: 7, grupoId: 5 })).resolves.toEqual(
      activeTests,
    );
    expect(tests.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE t.activo'),
      [7, 5, false],
    );
  });

  it('denies an unassigned questionnaire even with no assignments configured', async () => {
    tests.query.mockResolvedValue([]);
    const student = { id: 7, grupoId: null };

    await expect(service.findAvailable(student)).resolves.toEqual([]);
    await expect(service.assertStudentAccess(2, student)).rejects.toMatchObject(
      {
        status: 403,
      },
    );
    expect(tests.query).toHaveBeenLastCalledWith(expect.any(String), [
      7,
      null,
      false,
    ]);
  });

  it('toggles and persists the active status of an existing test', async () => {
    tests.findOne.mockResolvedValue({ id: 7, activo: true });
    tests.save.mockResolvedValue({ id: 7, activo: false });

    await expect(service.toggleActivo(7)).resolves.toEqual({
      id: 7,
      activo: false,
    });
    expect(tests.findOne).toHaveBeenCalledWith({ where: { id: 7 } });
    expect(tests.save).toHaveBeenCalledWith({ id: 7, activo: false });
  });

  it('rejects a missing test without saving', async () => {
    tests.findOne.mockResolvedValue(null);

    await expect(service.toggleActivo(7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(tests.save).not.toHaveBeenCalled();
  });
});
