import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const users = { findOne: jest.fn() };
  let strategy: JwtStrategy;

  beforeAll(async () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      JWT_SECRET: 'synthetic-test-key-with-32-characters',
    });
    try {
      const module = await Test.createTestingModule({
        providers: [
          JwtStrategy,
          { provide: getRepositoryToken(User), useValue: users },
        ],
      }).compile();
      strategy = module.get(JwtStrategy);
    } finally {
      jest.restoreAllMocks();
    }
  });

  beforeEach(() => jest.clearAllMocks());

  it.each([
    { sub: 0, exp: 100 },
    { sub: Number.MAX_SAFE_INTEGER + 1, exp: 100 },
    { sub: 7, exp: NaN },
  ])(
    'rejects invalid identifier or expiry data without querying users',
    async (payload) => {
      await expect(strategy.validate(payload)).rejects.toMatchObject({
        status: 401,
      });
      expect(users.findOne).not.toHaveBeenCalled();
    },
  );

  it('uses the current database role instead of a role claim', async () => {
    const user = { id: 7, rol: 'student' };
    users.findOne.mockResolvedValueOnce(user);
    const payload = { sub: 7, exp: 100, rol: 'admin' };
    await expect(strategy.validate(payload)).resolves.toEqual(user);
    expect(users.findOne).toHaveBeenCalledWith({ where: { id: 7 } });
  });

  it('rejects deleted accounts and unsupported stored roles', async () => {
    users.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 7, rol: 'other' });
    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(
        strategy.validate({ sub: 7, exp: 100 }),
      ).rejects.toMatchObject({ status: 401 });
    }
  });
});
