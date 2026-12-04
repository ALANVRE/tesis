import { EvaluationAttemptsService } from './evaluation-attempts.service';
import { Test } from '@nestjs/testing';
import { ResultadosController } from './resultados.controller';
import { ResultadosService } from './resultados.service';

describe('ResultadosController', () => {
  let controller: ResultadosController;
  const service = { findAllPaginated: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      controllers: [ResultadosController],
      providers: [
        { provide: ResultadosService, useValue: service },
        { provide: EvaluationAttemptsService, useValue: {} },
      ],
    }).compile();

    controller = module.get(ResultadosController);
  });

  it('converts paging parameters and forwards the filters', async () => {
    const page = { data: [], total: 0, page: 2, limit: 5, totalPages: 0 };
    service.findAllPaginated.mockResolvedValue(page);

    await expect(
      controller.findAll('2', '5', 'GHQ28', 'Ana', '2026-01-01', '2026-01-31'),
    ).resolves.toEqual(page);
    expect(service.findAllPaginated).toHaveBeenCalledWith({
      page: 2,
      limit: 5,
      tipo: 'GHQ28',
      search: 'Ana',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-01-31',
    });
  });
});
