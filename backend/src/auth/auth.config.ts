import { createHash } from 'node:crypto';
import { isEmail } from 'class-validator';

export const JWT_SCOPE = { issuer: 'uleampsico', audience: 'uleampsico-api' };

export function jwtSecret(value = process.env.JWT_SECRET): string {
  if (!value || Buffer.byteLength(value) < 32 || value !== value.trim()) {
    throw new Error(
      'JWT_SECRET debe tener al menos 32 bytes y no tener espacios exteriores',
    );
  }
  return value;
}

export function jwtLifetime(
  value = process.env.JWT_EXPIRES_IN ?? '1h',
): number {
  const match = /^(\d{1,5})([smh]?)$/.exec(value);
  const multipliers: Record<string, number> = { '': 1, s: 1, m: 60, h: 3600 };
  const seconds = match ? Number(match[1]) * multipliers[match[2]] : 0;
  if (seconds < 60 || seconds > 86400) {
    throw new Error(
      'JWT_EXPIRES_IN debe representar entre 60 segundos y 24 horas',
    );
  }
  return seconds;
}

export function validateEnvironment(
  config: Record<string, string | undefined>,
) {
  jwtSecret(config.JWT_SECRET ?? '');
  jwtLifetime(config.JWT_EXPIRES_IN ?? '1h');

  for (const key of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']) {
    if (!config[key]?.trim()) throw new Error(`Falta la variable ${key}`);
  }
  const port = config.DB_PORT ?? '5432';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('DB_PORT no es válido');
  }

  const email = config.INITIAL_ADMIN_EMAIL;
  const password = config.INITIAL_ADMIN_PASSWORD;
  if (email || password) {
    if (
      !email ||
      email.length > 150 ||
      !isEmail(email) ||
      !password ||
      password.trim().length < 16 ||
      Buffer.byteLength(password) > 72 ||
      isRetiredPassword(password)
    ) {
      throw new Error(
        'Configura INITIAL_ADMIN_EMAIL y una contraseña de 16 a 72 bytes',
      );
    }
  }
  return config;
}

// Fingerprints of the retired seed and SSO passwords.
const retiredPasswords = new Set([
  '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
  '2e63a1090735f47213fea3b974418e3e42437325f313b3d3d2f6238cc22298f9',
  '785177873a58c74059d52baf76b976a50dd638c79b7d2eeba4e467ba90e010ef',
]);

export function isRetiredPassword(password: string): boolean {
  return retiredPasswords.has(
    createHash('sha256').update(password).digest('hex'),
  );
}
