import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Like } from 'typeorm';
import { Resultado } from './entities/resultado.entity';
import { ResultadosService } from './resultados.service';

describe('ResultadosService', () => {
  let service: ResultadosService;
  const query = {
    setFindOptions: jest.fn(),
    offset: jest.fn(),
    limit: jest.fn(),
    getMany: jest.fn(),
  };
  const resultados = { createQueryBuilder: jest.fn(), count: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    resultados.createQueryBuilder.mockReturnValue(query);
    query.setFindOptions.mockReturnValue(query);
    query.offset.mockReturnValue(query);
    query.limit.mockReturnValue(query);
    const module = await Test.createTestingModule({
      providers: [
        ResultadosService,
        { provide: getRepositoryToken(Resultado), useValue: resultados },
      ],
    }).compile();

    service = module.get(ResultadosService);
  });

  it('applies defaults for an empty result set', async () => {
    query.getMany.mockResolvedValue([]);
    resultados.count.mockResolvedValue(0);

    await expect(service.findAllPaginated({})).resolves.toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 0,
    });
    expect(query.setFindOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
        order: { fechaFinalizacion: 'DESC', id: 'DESC' },
        relations: { intento: true },
      }),
    );
    expect(query.offset).toHaveBeenCalledWith(0);
    expect(query.limit).toHaveBeenCalledWith(50);
  });

  it('queries the requested page and calculates the total page count', async () => {
    const data = [{ id: 7, estudiante: 'Ana' }];
    query.getMany.mockResolvedValue(data);
    resultados.count.mockResolvedValue(11);

    await expect(
      service.findAllPaginated({
        page: 3,
        limit: 5,
        tipo: 'GHQ28',
        search: 'Ana',
      }),
    ).resolves.toEqual({
      data: [{ ...data[0], versionPublicada: null }],
      total: 11,
      page: 3,
      limit: 5,
      totalPages: 3,
    });
    expect(query.setFindOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tipo: 'GHQ28', estudiante: Like('%Ana%') },
        order: { fechaFinalizacion: 'DESC', id: 'DESC' },
        relations: { intento: true },
      }),
    );
    expect(resultados.count).toHaveBeenCalledWith({
      where: { tipo: 'GHQ28', estudiante: Like('%Ana%') },
    });
    expect(query.offset).toHaveBeenCalledWith(10);
    expect(query.limit).toHaveBeenCalledWith(5);
  });

  it('propagates database errors instead of returning an empty page', async () => {
    const error = new Error('Database query failed');
    query.getMany.mockRejectedValue(error);

    await expect(service.findAllPaginated({})).rejects.toBe(error);
  });
});
