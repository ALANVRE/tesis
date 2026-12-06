import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { User } from './entities/user.entity';
import { Grupo } from '../grupos/entities/grupo.entity';

describe('AuthService', () => {
  const email = 'usuario@example.test';
  const password = 'contraseña sintética de prueba';
  const query = {
    insert: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    orIgnore: jest.fn().mockReturnThis(),
    execute: jest.fn(),
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getCount: jest.fn(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
  };
  const users = {
    findOne: jest.fn(),
    existsBy: jest.fn(),
    save: jest.fn(),
    createQueryBuilder: jest.fn(() => query),
  };
  const groups = { existsBy: jest.fn() };
  const jwt = { sign: jest.fn(() => 'token-sintetico') };
  let service: AuthService;
  let admin: User;

  beforeAll(async () => {
    admin = {
      id: 7,
      email,
      nombre: 'Administrador',
      password: await bcrypt.hash(password, 4),
      rol: 'admin',
      grupoId: null,
      fechaCreacion: new Date(0),
    };
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: JwtService, useValue: jwt },
        { provide: getRepositoryToken(User), useValue: users },
        { provide: getRepositoryToken(Grupo), useValue: groups },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    const env = { ...process.env };
    delete env.INITIAL_ADMIN_EMAIL;
    delete env.INITIAL_ADMIN_PASSWORD;
    jest.replaceProperty(process, 'env', env);
  });
  afterEach(() => jest.restoreAllMocks());

  it('signs only the user identifier and omits the credential from the response', async () => {
    users.findOne.mockResolvedValueOnce(admin);
    await expect(service.login({ email, password })).resolves.toEqual({
      token: 'token-sintetico',
      usuario: { id: 7, email, nombre: 'Administrador', rol: 'admin' },
    });
    expect(jwt.sign).toHaveBeenCalledWith({ sub: 7 });
  });

  it('rejects oversized UTF-8 credentials before querying storage', async () => {
    await expect(
      service.login({ email, password: 'é'.repeat(37) }),
    ).rejects.toMatchObject({ status: 401 });
    expect(users.findOne).not.toHaveBeenCalled();
    expect(jwt.sign).not.toHaveBeenCalled();
  });

  it('gives the same status for an unknown account and a wrong password', async () => {
    users.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(admin);
    for (const candidate of [password, 'incorrecta']) {
      await expect(
        service.login({ email, password: candidate }),
      ).rejects.toMatchObject({ status: 401 });
    }
    expect(jwt.sign).not.toHaveBeenCalled();
  });

  it('skips provisioning without explicit configuration and with an existing administrator', async () => {
    await service.onModuleInit();
    expect(users.existsBy).not.toHaveBeenCalled();
    process.env.INITIAL_ADMIN_EMAIL = email;
    process.env.INITIAL_ADMIN_PASSWORD = password;
    users.existsBy.mockResolvedValueOnce(true);
    await service.onModuleInit();
    expect(users.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('provisions a hash and verifies that an administrator exists after insertion', async () => {
    process.env.INITIAL_ADMIN_EMAIL = email;
    process.env.INITIAL_ADMIN_PASSWORD = password;
    users.existsBy.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await service.onModuleInit();
    const [record] = query.values.mock.calls[0] as [
      { email: string; password: string; rol: string },
    ];
    expect(record).toMatchObject({ email, rol: 'admin' });
    expect(record.password).not.toBe(password);
    expect(await bcrypt.compare(password, record.password)).toBe(true);
    expect(query.orIgnore).toHaveBeenCalledTimes(1);
    expect(query.execute).toHaveBeenCalledTimes(1);
  });

  it('fails startup if an occupied email prevents provisioning', async () => {
    process.env.INITIAL_ADMIN_EMAIL = email;
    process.env.INITIAL_ADMIN_PASSWORD = password;
    users.existsBy.mockResolvedValueOnce(false).mockResolvedValueOnce(false);
    await expect(service.onModuleInit()).rejects.toThrow(
      'ya pertenece a otra cuenta',
    );
  });

  it('filters literal search and ungrouped students and clamps an oversized page', async () => {
    query.getCount.mockResolvedValueOnce(3);
    query.getMany.mockResolvedValueOnce([{ id: 5 }]);
    await expect(
      service.findStudentsPage({
        page: 9,
        limit: 2,
        group: 'none',
        search: '%',
      }),
    ).resolves.toEqual({
      data: [{ id: 5 }],
      total: 3,
      page: 2,
      limit: 2,
      totalPages: 2,
    });
    expect(query.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('lower(:search)'),
      { search: '%' },
    );
    expect(query.andWhere).toHaveBeenCalledWith('student.grupoId IS NULL');
    expect(query.offset).toHaveBeenCalledWith(2);
    expect(query.addOrderBy).toHaveBeenCalledWith('student.id', 'ASC');
  });

  it('returns a stable empty page without requesting data for a group', async () => {
    query.getCount.mockResolvedValueOnce(0);
    await expect(
      service.findStudentsPage({ page: 2, limit: 10, group: '3' }),
    ).resolves.toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
    expect(query.andWhere).toHaveBeenCalledWith(
      'student.grupoId = CAST(:group AS bigint)',
      { group: '3' },
    );
    expect(query.getMany).not.toHaveBeenCalled();
  });

  it('only modifies an existing student and group and omits credentials from the response', async () => {
    users.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...admin, rol: 'student' })
      .mockResolvedValueOnce({ ...admin, rol: 'student', grupoId: 3 });
    groups.existsBy.mockResolvedValueOnce(false);
    await expect(service.assignStudentToGroup(7, 3)).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.assignStudentToGroup(7, 3)).rejects.toMatchObject({
      status: 404,
    });
    expect(users.save).not.toHaveBeenCalled();
    await expect(service.assignStudentToGroup(7, null)).resolves.toEqual({
      id: 7,
      nombre: admin.nombre,
      email,
      grupoId: null,
    });
    expect(users.findOne).toHaveBeenCalledWith({
      where: { id: 7, rol: 'student' },
    });
    expect(groups.existsBy).toHaveBeenCalledTimes(1);
    expect(users.save).toHaveBeenCalledTimes(1);
  });
});
