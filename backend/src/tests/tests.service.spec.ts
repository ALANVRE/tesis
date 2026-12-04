import { In } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { Test as NestTest } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TestAssignment } from '../grupos/entities/test-assignment.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';
import { Test } from './entities/test.entity';
import { TestsService } from './tests.service';

describe('TestsService', () => {
  let service: TestsService;
  const tests = { find: jest.fn(), findOne: jest.fn(), save: jest.fn() };
  const assignments = { find: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await NestTest.createTestingModule({
      providers: [
        TestsService,
        { provide: getRepositoryToken(Test), useValue: tests },
        { provide: getRepositoryToken(TestAssignment), useValue: assignments },
        { provide: getRepositoryToken(Pregunta), useValue: {} },
      ],
    }).compile();

    service = module.get(TestsService);
  });

  it('lists only active tests assigned to the student or their group', async () => {
    const activeTests = [{ id: 2, activo: true }];
    tests.find.mockResolvedValue(activeTests);

    assignments.find.mockResolvedValue([{ testId: 2 }, { testId: 2 }]);
    await expect(service.findAvailable({ id: 7, grupoId: 5 })).resolves.toEqual(
      activeTests,
    );
    expect(tests.find).toHaveBeenCalledWith({
      where: { id: In([2]), activo: true },
      order: { id: 'ASC' },
    });
    expect(assignments.find).toHaveBeenCalledWith({
      where: [{ estudianteId: 7 }, { grupoId: 5 }],
    });
  });

  it('denies an unassigned questionnaire even with no assignments configured', async () => {
    assignments.find.mockResolvedValue([]);
    const student = { id: 7, grupoId: null };

    await expect(service.findAvailable(student)).resolves.toEqual([]);
    await expect(service.assertStudentAccess(2, student)).rejects.toMatchObject(
      {
        status: 403,
      },
    );
    expect(tests.find).not.toHaveBeenCalled();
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
