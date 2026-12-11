import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

const WINDOW_MS = 60_000;
const VIEWER = /^[a-z][a-z0-9-]{0,39}$/;

function attemptLimit(
  totalLimit: number,
  viewerLimit: number,
  now: () => number,
) {
  const counts = new Map<string, number>();
  let expires = 0;
  let total = 0;
  return (viewer: string) => {
    const time = now();
    if (time >= expires) {
      expires = time + WINDOW_MS;
      total = 0;
      counts.clear();
    }
    const count = counts.get(viewer) ?? 0;
    if (total >= totalLimit || count >= viewerLimit) {
      return Math.max(1, Math.ceil((expires - time) / 1000));
    }
    total++;
    counts.set(viewer, count + 1);
    return 0;
  };
}

export function demoAccess(env = process.env, now = Date.now) {
  if (env.DEMO_MODE === undefined || env.DEMO_MODE === '0') {
    if (env.DEMO_GATEWAY_KEY) {
      throw new Error('DEMO_GATEWAY_KEY requiere DEMO_MODE=1');
    }
    return undefined;
  }
  const key = env.DEMO_GATEWAY_KEY ?? '';
  const origin = env.CORS_ORIGIN ?? '';
  const url = URL.canParse(origin) ? new URL(origin) : undefined;
  if (
    env.DEMO_MODE !== '1' ||
    !/^[a-f0-9]{64}$/.test(key) ||
    url?.protocol !== 'https:' ||
    url.origin !== origin ||
    env.DB_SSL_MODE !== 'verify-full' ||
    env.INITIAL_ADMIN_EMAIL ||
    env.INITIAL_ADMIN_PASSWORD
  ) {
    throw new Error('Perfil de demostración incompleto o inseguro');
  }

  const expected = Buffer.from(key, 'hex');
  const inviteLimit = attemptLimit(45, 8, now);
  const loginLimit = attemptLimit(60, 10, now);
  const middleware: RequestHandler = (request, response, next) => {
    const supplied = request.get('X-Demo-Gateway-Key') ?? '';
    const callerOrigin = request.get('Origin');
    response.setHeader('Cache-Control', 'no-store');
    if (
      !/^[a-f0-9]{64}$/.test(supplied) ||
      !timingSafeEqual(Buffer.from(supplied, 'hex'), expected) ||
      (callerOrigin !== undefined && callerOrigin !== origin)
    ) {
      response.status(403).json({ message: 'Acceso restringido' });
      return;
    }
    const encoding = request.get('Content-Encoding');
    if (
      encoding !== undefined &&
      encoding.trim().toLowerCase() !== 'identity'
    ) {
      response.status(415).json({ message: 'Usa un cuerpo sin compresión' });
      return;
    }
    const path = request.path.toLowerCase().replace(/\/+$/, '');
    const admission = path === '/api/demo-admission-check';
    const login = path === '/api/auth/login';
    if (admission || (login && request.method === 'POST')) {
      const viewer = request.get('X-Demo-Viewer') ?? '';
      if (request.method !== 'POST' || !VIEWER.test(viewer)) {
        response.status(403).json({ message: 'Acceso restringido' });
        return;
      }
      const retry = (admission ? inviteLimit : loginLimit)(viewer);
      if (retry) {
        response.setHeader('Retry-After', String(retry));
        response.status(429).json({ message: 'Espera antes de reintentar' });
        return;
      }
      if (admission) {
        response.status(204).end();
        return;
      }
    }
    next();
  };
  return { origin, middleware };
}
