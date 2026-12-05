import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { User } from '../auth/entities/user.entity';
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

  it('uses the authenticated student for availability', async () => {
    const tests = [{ id: 2 }];
    service.findAvailable.mockResolvedValue(tests);

    const user = Object.assign(new User(), { id: 7, rol: 'student' });
    await expect(controller.findAvailable(user)).resolves.toEqual(tests);
    expect(service.findAvailable).toHaveBeenCalledWith(user);
  });

  it('propagates a missing test error from the service', async () => {
    const error = new NotFoundException('El test con ID 7 no existe');
    service.findOne.mockRejectedValue(error);

    await expect(
      controller.findOne(7, Object.assign(new User(), { rol: 'admin' })),
    ).rejects.toBe(error);
    expect(service.findOne).toHaveBeenCalledWith(7);
  });
});
