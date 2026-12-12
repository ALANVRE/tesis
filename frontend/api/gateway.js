import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const privateShell = new URL('../demo-private/index.html', import.meta.url);
const COOKIE = '__Host-tesis-demo';
const SESSION_SECONDS = 3600;
const UPSTREAM_TIMEOUT_MS = 52_000;
const hex = /^[a-f0-9]{64}$/;
const aliasPattern = /^[a-z][a-z0-9-]{0,39}$/;
const methods = new Set(['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE']);
const admissionForm = '<h1>Demostración privada</h1><form method="post" action="/api/gateway"><label>Alias <input name="alias" required maxlength="40" autocomplete="username"></label><label>Código <input name="code" type="password" required maxlength="64" autocomplete="current-password"></label><button>Entrar</button></form>';
const exitForm = '<h1>Cerrar el acceso a la demostración</h1><form method="post" action="/api/gateway?exit=1"><button>Cerrar acceso</button></form>';

function httpsOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== value) throw new Error();
  return url;
}

function configuration(env) {
  if (env.VERCEL_ENV !== 'production') throw new Error();
  const origin = httpsOrigin(env.DEMO_VERCEL_ORIGIN);
  const backend = httpsOrigin(env.DEMO_RENDER_ORIGIN);
  if (origin.host === backend.host || !hex.test(env.DEMO_GATEWAY_KEY ?? '') ||
      !hex.test(env.DEMO_SESSION_SECRET ?? '') || env.DEMO_GATEWAY_KEY === env.DEMO_SESSION_SECRET) {
    throw new Error();
  }
  const records = JSON.parse(env.DEMO_VIEWERS_JSON);
  const entries = Object.entries(records).map(([alias, record]) => {
    const expiry = Date.parse(record?.expiresAt);
    if (!aliasPattern.test(alias) || typeof record?.sha256 !== 'string' ||
        !hex.test(record.sha256) || !Number.isFinite(expiry) ||
        new Date(expiry).toISOString().replace('.000Z', 'Z') !== record.expiresAt) {
      throw new Error();
    }
    return [alias, { digest: record.sha256, expires: Math.floor(expiry / 1000) }];
  });
  if (!entries.length || entries.length > 20 ||
      new Set(entries.map(([, invite]) => invite.digest)).size !== entries.length) {
    throw new Error();
  }
  return { origin, backend, viewers: new Map(entries), key: env.DEMO_GATEWAY_KEY, secret: env.DEMO_SESSION_SECRET };
}

function equal(provided, expected) {
  return hex.test(provided) && timingSafeEqual(Buffer.from(provided, 'hex'), Buffer.from(expected, 'hex'));
}

function signature(config, alias, expires, digest) {
  return createHmac('sha256', Buffer.from(config.secret, 'hex'))
    .update([alias, expires, digest].join('.')).digest('hex');
}

function sessionViewer(request, config, now) {
  const cookies = (request.headers.cookie ?? '').split(';').map((value) => value.trim());
  const entries = cookies.filter((value) => value.startsWith(COOKIE + '='));
  if (entries.length !== 1) return undefined;
  const parts = entries[0].slice(COOKIE.length + 1).split('.');
  const [alias, expiry, signed] = parts;
  const invite = config.viewers.get(alias);
  const expires = Number(expiry);
  if (parts.length === 3 && invite && Number.isSafeInteger(expires) &&
      expires > now && expires <= now + SESSION_SECONDS && expires <= invite.expires &&
      equal(signed, signature(config, alias, expiry, invite.digest))) return { alias, expires };
  return undefined;
}

function sendHtml(response, status, markup) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end('<!doctype html><html lang="es"><meta charset="utf-8"><title>Demostración académica</title><main>' + markup + '</main></html>');
}

function setSession(response, value, maxAge) {
  response.setHeader('Set-Cookie', COOKIE + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + maxAge);
  response.statusCode = 303;
  response.setHeader('Location', '/');
  response.end();
}

function upstreamHeaders(config, viewer) {
  return {
    'X-Demo-Gateway-Key': config.key,
    'X-Demo-Viewer': viewer,
    Origin: config.origin.origin,
    Accept: 'application/json',
  };
}

function copyRetryAfter(response, upstream) {
  const retry = upstream.headers.get('retry-after') ?? '';
  if (/^\d{1,5}$/.test(retry)) response.setHeader('Retry-After', retry);
}

async function discardBody(response) {
  await response.body?.cancel().catch(() => {});
}

function unavailable(response, html) {
  console.warn('[demo-gateway] backend-unavailable');
  const message = 'El servicio está iniciando o no está disponible. Espera y reintenta manualmente.';
  response.setHeader('Retry-After', '15');
  if (html) return sendHtml(response, 503, '<p>' + message + '</p>' + admissionForm);
  response.statusCode = 503;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  return response.end(JSON.stringify({ message }));
}

async function handleAdmission(request, response, config, now, fetchUpstream) {
  const denied = () => sendHtml(response, 401, '<p>Acceso rechazado.</p>' + admissionForm);
  const contentType = request.headers['content-type']?.split(';')[0];
  if (contentType !== 'application/x-www-form-urlencoded' || Number(request.headers['content-length']) > 512) return denied();
  const body = typeof request.body === 'string' ? Object.fromEntries(new URLSearchParams(request.body)) : request.body;
  const { alias, code } = body ?? {};
  if (typeof alias !== 'string' || typeof code !== 'string' || !aliasPattern.test(alias) || !hex.test(code)) return denied();
  let permit;
  try {
    permit = await fetchUpstream(new URL('/api/demo-admission-check', config.backend), {
      method: 'POST',
      headers: upstreamHeaders(config, alias),
      redirect: 'error',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return unavailable(response, true);
  }
  if (permit.status === 429) {
    copyRetryAfter(response, permit);
    await discardBody(permit);
    return sendHtml(response, 429, '<p>Espera antes de reintentar.</p>' + admissionForm);
  }
  if (permit.status !== 204) {
    await discardBody(permit);
    return unavailable(response, true);
  }
  const invite = config.viewers.get(alias);
  const claimed = createHash('sha256').update(code).digest('hex');
  if (!equal(claimed, invite?.digest ?? '0'.repeat(64)) || !invite) return denied();
  const issued = now();
  const expires = Math.min(issued + SESSION_SECONDS, invite.expires);
  if (expires <= issued) return denied();
  return setSession(response, [alias, expires, signature(config, alias, expires, invite.digest)].join('.'), expires - issued);
}

async function proxy(request, response, config, query, route, viewer, fetchUpstream) {
  if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(route) || route.length > 250 ||
      route.toLowerCase() === 'demo-admission-check' || !methods.has(request.method)) {
    response.statusCode = 404;
    return response.end();
  }

  const url = new URL('/api/' + route, config.backend);
  url.search = query.toString();
  const headers = upstreamHeaders(config, viewer);
  if (typeof request.headers.authorization === 'string' && /^Bearer [A-Za-z0-9_.-]+$/.test(request.headers.authorization)) {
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
      return unavailable(response, false);
    }
    if (upstream.status === 429) copyRetryAfter(response, upstream);
    // Only pass the JSON API and the two catalogue headers needed by the browser.
    const type = upstream.headers.get('content-type');
    const payload = type?.startsWith('application/json') ? Buffer.from(await upstream.arrayBuffer()) : null;
    if (payload === null) await discardBody(upstream);
    response.statusCode = upstream.status;
    for (const name of ['x-catalog-version', 'x-publication-version']) {
      const value = upstream.headers.get(name);
      if (value) response.setHeader(name, value);
    }
    if (payload) response.setHeader('Content-Type', 'application/json; charset=utf-8');
    return response.end(payload);
  } catch {
    return unavailable(response, false);
  }
}

export function createGateway({ env = process.env, now = () => Math.floor(Date.now() / 1000),
  fetchUpstream = fetch, loadShell = () => readFile(privateShell) } = {}) {
  return async (request, response) => {
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");

    let config;
    try {
      config = configuration(env);
    } catch {
      console.warn('[demo-gateway] configuration-invalid');
      return sendHtml(response, 503, '<h1>Demostración no disponible</h1>');
    }
    if (request.headers.host !== config.origin.host ||
        (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.origin !== config.origin.origin)) {
      return sendHtml(response, 403, '<h1>Acceso restringido</h1>');
    }
    const encoding = request.headers['content-encoding'];
    if (encoding !== undefined && encoding.trim().toLowerCase() !== 'identity') {
      return sendHtml(response, 415, '<h1>Usa un cuerpo sin compresión</h1>');
    }

    const query = new URL(request.url ?? '/', config.origin).searchParams;
    const routes = query.getAll('route');
    const exit = query.get('exit') === '1';
    if (routes.length) {
      const requestedAt = now();
      const session = sessionViewer(request, config, requestedAt);
      if (!session) {
        response.setHeader('X-Demo-Session', 'expired');
        response.statusCode = 401;
        return response.end();
      }
      if (routes.length !== 1) {
        response.statusCode = 400;
        return response.end();
      }
      query.delete('route');
      response.setHeader('X-Demo-Session-Seconds', String(session.expires - requestedAt));
      return proxy(request, response, config, query, routes[0], session.alias, fetchUpstream);
    }
    if (request.method === 'POST') {
      if (exit) return setSession(response, '', 0);
      return handleAdmission(request, response, config, now, fetchUpstream);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.statusCode = 405;
      return response.end();
    }
    if (exit) return sendHtml(response, 200, exitForm);
    if (!sessionViewer(request, config, now())) return sendHtml(response, 401, admissionForm);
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
