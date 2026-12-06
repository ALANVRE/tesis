import { Test as NestTest } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Grupo } from './entities/grupo.entity';
import { TestAssignment } from './entities/test-assignment.entity';
import { User } from '../auth/entities/user.entity';
import { Test } from '../tests/entities/test.entity';
import { GruposService } from './grupos.service';

describe('GruposService', () => {
  const manager = {
    findOne: jest.fn(),
    countBy: jest.fn(),
    findBy: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };
  const transaction = jest.fn(
    (work: (tx: typeof manager) => Promise<unknown>) => work(manager),
  );
  const grupos = {
    count: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    manager: { transaction },
  };
  const users = { find: jest.fn(), findOne: jest.fn() };
  const assignments = {
    find: jest.fn(),
    findOne: jest.fn(),
    query: jest.fn(),
    manager: { transaction },
  };
  let service: GruposService;

  beforeAll(async () => {
    const module = await NestTest.createTestingModule({
      providers: [
        GruposService,
        { provide: getRepositoryToken(Grupo), useValue: grupos },
        { provide: getRepositoryToken(TestAssignment), useValue: assignments },
        { provide: getRepositoryToken(User), useValue: users },
        { provide: getRepositoryToken(Test), useValue: {} },
      ],
    }).compile();
    service = module.get(GruposService);
  });

  beforeEach(() => jest.clearAllMocks());

  it('does not duplicate the initial faculties when groups already exist', async () => {
    grupos.count.mockResolvedValueOnce(5);
    await service.onModuleInit();
    expect(grupos.save).not.toHaveBeenCalled();
  });

  it('checks existence and performs both writes through one transaction manager', async () => {
    const group = { id: 4, nombre: 'Grupo sintético' };
    manager.findOne.mockResolvedValueOnce(group);
    manager.remove.mockResolvedValueOnce({ nombre: group.nombre });
    await expect(service.remove(4)).resolves.toEqual({ nombre: group.nombre });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(manager.findOne).toHaveBeenCalledWith(Grupo, {
      where: { id: 4 },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.update).toHaveBeenCalledWith(
      User,
      { grupoId: 4 },
      { grupoId: null },
    );
    expect(manager.remove).toHaveBeenCalledWith(Grupo, group);
    expect(manager.update.mock.invocationCallOrder[0]).toBeLessThan(
      manager.remove.mock.invocationCallOrder[0],
    );
  });

  it('returns 404 without writing when the group does not exist', async () => {
    manager.findOne.mockResolvedValueOnce(null);
    await expect(service.remove(4)).rejects.toMatchObject({ status: 404 });
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.remove).not.toHaveBeenCalled();
  });

  it('propagates a delete failure through the transaction boundary', async () => {
    manager.findOne.mockResolvedValueOnce({ id: 4 });
    const failure = new Error('Fallo sintético al eliminar');
    manager.remove.mockRejectedValueOnce(failure);
    await expect(service.remove(4)).rejects.toBe(failure);
    expect(manager.update).toHaveBeenCalledTimes(1);
    expect(manager.remove).toHaveBeenCalledTimes(1);
  });

  it('returns only public student fields for the selected group', async () => {
    grupos.findOne.mockResolvedValueOnce({ id: 4 });
    users.find.mockResolvedValueOnce([
      {
        id: 7,
        nombre: 'Estudiante',
        email: 'e@example.test',
        password: 'hash',
      },
    ]);
    await expect(service.getGrupoStudents(4)).resolves.toEqual([
      { id: 7, nombre: 'Estudiante', email: 'e@example.test' },
    ]);
    expect(users.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { grupoId: 4, rol: 'student' } }),
    );
  });

  it('keeps the established questionnaire projection for populated group assignments', async () => {
    grupos.findOne.mockResolvedValueOnce({ id: 4 });
    assignments.find.mockResolvedValueOnce([
      { id: 8, test: null },
      {
        id: 9,
        test: {
          id: 2,
          nombre: 'Cuestionario',
          tipo: 'GHQ28',
          activo: true,
          descripcion: 'Otro campo',
        },
      },
    ]);
    await expect(service.getGrupoTests(4)).resolves.toEqual([
      {
        assignmentId: 9,
        id: 2,
        nombre: 'Cuestionario',
        tipo: 'GHQ28',
        activo: true,
      },
    ]);
  });

  it('validates missing and ineligible recipients before saving', async () => {
    await expect(service.assignTest({ testId: 2 })).rejects.toMatchObject({
      status: 400,
    });
    expect(assignments.manager.transaction).not.toHaveBeenCalled();
    manager.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 2 })
      .mockResolvedValueOnce({ id: 2 });
    manager.countBy.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    await expect(
      service.assignTest({ testId: 2, grupoIds: [4] }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.assignTest({ testId: 2, grupoIds: [4] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.assignTest({ testId: 2, estudianteIds: [7] }),
    ).rejects.toMatchObject({ status: 400 });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('locks the questionnaire and stores only new recipients after deduplication', async () => {
    manager.findOne.mockResolvedValueOnce({ id: 2 });
    manager.countBy.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    manager.findBy.mockResolvedValueOnce([{ grupoId: 4 }, { estudianteId: 7 }]);
    manager.save.mockResolvedValueOnce([
      { id: 12, testId: 2, estudianteId: 8 },
    ]);
    await expect(
      service.assignTest({
        testId: 2,
        grupoIds: [4, 4],
        estudianteIds: [7, 8, 8],
      }),
    ).resolves.toEqual({
      created: 1,
      assignments: [{ id: 12, testId: 2, estudianteId: 8 }],
    });
    expect(manager.findOne).toHaveBeenCalledWith(Test, {
      where: { id: 2 },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.save).toHaveBeenCalledWith(TestAssignment, [
      { testId: 2, estudianteId: 8 },
    ]);
  });

  it('keeps the cursor on the last visible row and binds filters separately', async () => {
    const data = [
      { id: 3, nombre: 'Primero', assignmentId: 9 },
      { id: 4, nombre: 'Siguiente', assignmentId: 11 },
    ];
    assignments.query.mockResolvedValueOnce([{ data, total: 3 }]);
    await expect(
      service.getTestAssignments(2, {
        kind: 'grupo',
        after: 5,
        limit: 1,
        recipientId: 3,
        search: '%',
      }),
    ).resolves.toEqual({ data: [data[0]], total: 3, limit: 1, next: 9 });
    expect(assignments.query).toHaveBeenCalledWith(
      expect.stringContaining('JOIN grupos'),
      [2, 3, '%', 5, 2],
    );
  });

  it('returns a terminal empty cursor for a direct-assignment page', async () => {
    assignments.query.mockResolvedValueOnce([{ data: [], total: 2 }]);
    await expect(
      service.getTestAssignments(2, {
        kind: 'estudiante',
        after: 99,
        limit: 10,
      }),
    ).resolves.toEqual({ data: [], total: 2, limit: 10, next: null });
    expect(assignments.query).toHaveBeenCalledWith(
      expect.stringContaining('JOIN users'),
      [2, null, null, 99, 11],
    );
  });

  it('rejects an out-of-range identifier before querying the database', async () => {
    await expect(
      service.getTestAssignments(2_147_483_648, {
        kind: 'estudiante',
        after: 0,
        limit: 10,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(assignments.query).not.toHaveBeenCalled();
  });

  it('uses a direct assignment before a group and denies a student with neither', async () => {
    users.findOne
      .mockResolvedValueOnce({ grupoId: 4 })
      .mockResolvedValueOnce({ grupoId: 4 })
      .mockResolvedValueOnce({ grupoId: null });
    assignments.findOne
      .mockResolvedValueOnce({ id: 5 })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 6 })
      .mockResolvedValueOnce(null);
    await expect(service.isTestAvailableForStudent(2, 7)).resolves.toBe(true);
    expect(assignments.findOne).toHaveBeenCalledTimes(1);
    await expect(service.isTestAvailableForStudent(2, 7)).resolves.toBe(true);
    expect(assignments.findOne).toHaveBeenLastCalledWith({
      where: { testId: 2, grupoId: 4 },
    });
    await expect(service.isTestAvailableForStudent(2, 7)).resolves.toBe(false);
  });
});
