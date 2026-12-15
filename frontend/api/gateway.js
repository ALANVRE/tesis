import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';

const privateShell = new URL('../demo-private/index.html', import.meta.url);
const UPSTREAM_TIMEOUT_MS = 52_000;
const hex = /^[a-f0-9]{64}$/;
const methods = new Set(['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE']);

function httpsOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== value) throw new Error();
  return url;
}

function configuration(env) {
  if (env.VERCEL_ENV !== 'production') throw new Error();
  const origin = httpsOrigin(env.DEMO_VERCEL_ORIGIN);
  const backend = httpsOrigin(env.DEMO_RENDER_ORIGIN);
  if (origin.host === backend.host || !hex.test(env.DEMO_GATEWAY_KEY ?? '')) {
    throw new Error();
  }
  return { origin, backend, key: env.DEMO_GATEWAY_KEY };
}

function sendHtml(response, status, markup) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(
    '<!doctype html><html lang="es"><meta charset="utf-8"><title>Demostración académica</title><main>' +
      markup +
      '</main></html>',
  );
}

function copyRetryAfter(response, upstream) {
  const retry = upstream.headers.get('retry-after') ?? '';
  if (/^\d{1,5}$/.test(retry)) response.setHeader('Retry-After', retry);
}

async function discardBody(response) {
  await response.body?.cancel().catch(() => {});
}

function unavailable(response) {
  console.warn('[demo-gateway] backend-unavailable');
  const message =
    'El servicio está iniciando o no está disponible. Espera y reintenta manualmente.';
  response.setHeader('Retry-After', '15');
  response.statusCode = 503;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  return response.end(JSON.stringify({ message }));
}

async function proxy(request, response, config, query, route, fetchUpstream) {
  if (
    !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(route) ||
    route.length > 250 ||
    route.toLowerCase() === 'demo-admission-check' ||
    !methods.has(request.method)
  ) {
    response.statusCode = 404;
    return response.end();
  }

  const url = new URL('/api/' + route, config.backend);
  url.search = query.toString();
  const clientIp = request.headers['x-vercel-forwarded-for'];
  if (typeof clientIp !== 'string' || !isIP(clientIp)) {
    response.statusCode = 403;
    return response.end();
  }
  const headers = {
    'X-Demo-Gateway-Key': config.key,
    'X-Demo-Client-Ip':
      isIP(clientIp) === 6 ? new URL('http://[' + clientIp + ']').hostname.slice(1, -1) : clientIp,
    Origin: config.origin.origin,
    Accept: 'application/json',
  };
  if (
    typeof request.headers.authorization === 'string' &&
    /^Bearer [A-Za-z0-9_.-]+$/.test(request.headers.authorization)
  ) {
    headers.Authorization = request.headers.authorization;
  }
  let body;
  if (request.body !== undefined && request.method !== 'GET' && request.method !== 'HEAD') {
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
      response.statusCode = 415;
      return response.end();
    }
    body = typeof request.body === 'string' ? request.body : JSON.stringify(request.body);
    if (Buffer.byteLength(body) > 100 * 1024) {
      response.statusCode = 413;
      return response.end();
    }
    headers['Content-Type'] = 'application/json';
  }
  try {
    const upstream = await fetchUpstream(url, {
      method: request.method,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if ([502, 503, 504].includes(upstream.status)) {
      await discardBody(upstream);
      return unavailable(response);
    }
    if (upstream.status === 429) copyRetryAfter(response, upstream);
    // Only pass the JSON API and the two catalogue headers needed by the browser.
    const type = upstream.headers.get('content-type');
    const payload = type?.startsWith('application/json')
      ? Buffer.from(await upstream.arrayBuffer())
      : null;
    if (payload === null) await discardBody(upstream);
    response.statusCode = upstream.status;
    for (const name of ['x-catalog-version', 'x-publication-version']) {
      const value = upstream.headers.get(name);
      if (value) response.setHeader(name, value);
    }
    if (payload) response.setHeader('Content-Type', 'application/json; charset=utf-8');
    return response.end(payload);
  } catch {
    return unavailable(response);
  }
}

export function createGateway({
  env = process.env,
  fetchUpstream = fetch,
  loadShell = () => readFile(privateShell),
} = {}) {
  return async (request, response) => {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );

    let config;
    try {
      config = configuration(env);
    } catch {
      console.warn('[demo-gateway] configuration-invalid');
      return sendHtml(response, 503, '<h1>Demostración no disponible</h1>');
    }
    if (
      request.headers.host !== config.origin.host ||
      (request.method !== 'GET' &&
        request.method !== 'HEAD' &&
        request.headers.origin !== config.origin.origin)
    ) {
      return sendHtml(response, 403, '<h1>Acceso restringido</h1>');
    }
    const encoding = request.headers['content-encoding'];
    if (encoding !== undefined && encoding.trim().toLowerCase() !== 'identity') {
      return sendHtml(response, 415, '<h1>Usa un cuerpo sin compresión</h1>');
    }

    const query = new URL(request.url ?? '/', config.origin).searchParams;
    const routes = query.getAll('route');
    if (routes.length) {
      if (routes.length !== 1) {
        response.statusCode = 400;
        return response.end();
      }
      query.delete('route');
      return proxy(request, response, config, query, routes[0], fetchUpstream);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.statusCode = 405;
      return response.end();
    }
    try {
      const shell = await loadShell();
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      return response.end(request.method === 'HEAD' ? undefined : shell);
    } catch {
      console.warn('[demo-gateway] private-shell-unavailable');
      return sendHtml(response, 503, '<h1>Demostración no disponible</h1>');
    }
  };
}

export default createGateway();
