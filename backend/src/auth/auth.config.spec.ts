import { randomBytes } from 'node:crypto';
import { jwtLifetime, validateEnvironment } from './auth.config';

describe('security configuration', () => {
  const configuration = {
    DB_HOST: '127.0.0.1',
    DB_USER: 'test',
    DB_NAME: 'test',
    DB_PASSWORD: randomBytes(32).toString('hex'),
    JWT_SECRET: randomBytes(32).toString('hex'),
  };

  it('requires both database credentials and a suitably long JWT secret', () => {
    expect(() =>
      validateEnvironment({ ...configuration, JWT_SECRET: '' }),
    ).toThrow('JWT_SECRET');
    expect(() =>
      validateEnvironment({ ...configuration, JWT_SECRET: 'too-short' }),
    ).toThrow('JWT_SECRET');
    expect(() =>
      validateEnvironment({ ...configuration, DB_PASSWORD: '' }),
    ).toThrow('DB_PASSWORD');
    expect(validateEnvironment(configuration)).toEqual(configuration);
  });

  it('only accepts bounded session lifetimes', () => {
    expect(jwtLifetime('1h')).toBe(3600);
    expect(jwtLifetime('60')).toBe(60);
    expect(() => jwtLifetime('7d')).toThrow('JWT_EXPIRES_IN');
    expect(() => jwtLifetime('25h')).toThrow('JWT_EXPIRES_IN');
  });

  it('requires both variables for initial administrator provisioning', () => {
    expect(() =>
      validateEnvironment({
        ...configuration,
        INITIAL_ADMIN_EMAIL: 'admin@example.test',
      }),
    ).toThrow('INITIAL_ADMIN_EMAIL');
  });
});
