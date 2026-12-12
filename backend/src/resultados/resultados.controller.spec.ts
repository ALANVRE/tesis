import { EvaluationWorkflow } from '../evaluaciones/workflow.service';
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
        { provide: EvaluationWorkflow, useValue: {} },
      ],
    }).compile();

    controller = module.get(ResultadosController);
  });

  it('forwards validated paging parameters and filters', async () => {
    const page = { data: [], total: 0, page: 2, limit: 5, totalPages: 0 };
    service.findAllPaginated.mockResolvedValue(page);

    await expect(
      controller.findAll({
        page: 2,
        limit: 5,
        tipo: 'GHQ28',
        search: 'Ana',
        fechaInicio: '2026-01-01',
        fechaFin: '2026-01-31',
      }),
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
