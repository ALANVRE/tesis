import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Like } from 'typeorm';
import { Resultado } from './entities/resultado.entity';
import { ResultadosService } from './resultados.service';

describe('ResultadosService', () => {
  let service: ResultadosService;
  const resultados = { findAndCount: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ResultadosService,
        { provide: getRepositoryToken(Resultado), useValue: resultados },
      ],
    }).compile();

    service = module.get(ResultadosService);
  });

  it('applies defaults for an empty result set', async () => {
    resultados.findAndCount.mockResolvedValue([[], 0]);

    await expect(service.findAllPaginated({})).resolves.toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 50,
      totalPages: 0,
    });
    expect(resultados.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
        order: { fechaFinalizacion: 'DESC', id: 'DESC' },
        relations: { intento: true },
        skip: 0,
        take: 50,
      }),
    );
  });

  it('queries the requested page and calculates the total page count', async () => {
    const data = [{ id: 7, estudiante: 'Ana' }];
    resultados.findAndCount.mockResolvedValue([data, 11]);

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
    expect(resultados.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tipo: 'GHQ28', estudiante: Like('%Ana%') },
        order: { fechaFinalizacion: 'DESC', id: 'DESC' },
        relations: { intento: true },
        skip: 10,
        take: 5,
      }),
    );
  });

  it('propagates database errors instead of returning an empty page', async () => {
    const error = new Error('Database query failed');
    resultados.findAndCount.mockRejectedValue(error);

    await expect(service.findAllPaginated({})).rejects.toBe(error);
  });
});
