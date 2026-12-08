import { BadRequestException, HttpException, Logger } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { AllExceptionsFilter } from './http-exception.filter';

describe('AllExceptionsFilter', () => {
  const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const context = new ExecutionContextHost([
    { path: '/api/prueba', method: 'GET' },
    response,
  ]);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: new Date(0) });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each([
    [new BadRequestException(['Dato inválido']), 400, ['Dato inválido']],
    [new HttpException('No autorizado', 401), 401, ['No autorizado']],
    [
      new HttpException({ message: ['Campo inválido', 7] }, 400),
      400,
      ['Http Exception'],
    ],
  ])(
    'conserves HTTP status and emits only textual messages',
    (error, status, message) => {
      new AllExceptionsFilter().catch(error, context);
      expect(response.status).toHaveBeenCalledWith(status);
      expect(response.json).toHaveBeenCalledWith({
        statusCode: status,
        path: '/api/prueba',
        message,
        timestamp: new Date(0).toISOString(),
      });
    },
  );

  it('does not publish database error details in the response or logs', () => {
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    new AllExceptionsFilter().catch(new Error('Detalle interno'), context);
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: ['Error interno del servidor'] }),
    );
    expect(logger).toHaveBeenCalledWith(
      'Error interno al procesar una solicitud GET',
    );
  });
});
