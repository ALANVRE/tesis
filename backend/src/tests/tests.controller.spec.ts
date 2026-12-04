import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { TestsController } from './tests.controller';
import { TestsService } from './tests.service';

describe('TestsController', () => {
  let controller: TestsController;
  const service = { findAvailable: jest.fn(), findOne: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      controllers: [TestsController],
      providers: [{ provide: TestsService, useValue: service }],
    }).compile();

    controller = module.get(TestsController);
  });

  it('converts the student query parameter to a numeric ID', async () => {
    const tests = [{ id: 2 }];
    service.findAvailable.mockResolvedValue(tests);

    await expect(controller.findAvailable('7')).resolves.toEqual(tests);
    expect(service.findAvailable).toHaveBeenCalledWith(7);
  });

  it('propagates a missing test error from the service', async () => {
    const error = new NotFoundException('El test con ID 7 no existe');
    service.findOne.mockRejectedValue(error);

    await expect(controller.findOne('7')).rejects.toBe(error);
    expect(service.findOne).toHaveBeenCalledWith(7);
  });
});
