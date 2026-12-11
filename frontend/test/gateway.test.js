import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { test } from 'node:test';
import { createGateway } from '../api/gateway.js';

const code = randomBytes(32).toString('hex');
const origin = 'https://demo.example.test';
const invitation = { sha256: createHash('sha256').update(code).digest('hex'), expiresAt: '1970-01-01T02:00:00Z' };
const env = {
  VERCEL_ENV: 'production',
  DEMO_VERCEL_ORIGIN: origin,
  DEMO_RENDER_ORIGIN: 'https://backend.example.test',
  DEMO_GATEWAY_KEY: randomBytes(32).toString('hex'),
  DEMO_SESSION_SECRET: randomBytes(32).toString('hex'),
  DEMO_VIEWERS_JSON: JSON.stringify({ tribunal: invitation }),
};
const credentials = { alias: 'tribunal', code };
const contentType = { 'content-type': 'application/x-www-form-urlencoded' };
function tester(settings = {}) {
  const calls = [];
  const permits = [];
  const fetchUpstream = async (url, options) => {
    if (url.pathname === '/api/demo-admission-check') {
      permits.push([url, options]);
      return new Response(null, { status: 204 });
    }
    calls.push([url, options]);
    return Response.json({ ok: true }, { headers: { 'x-catalog-version': 'v1', 'set-cookie': 'never=forward' } });
  };
  const gateway = createGateway({ env, now: () => 1000, fetchUpstream, loadShell: async () => '<div id="root"></div>', ...settings });
  async function request(url, { method = 'GET', body, headers = {} } = {}) {
    const received = new Map();
    let payload;
    const response = { statusCode: 200, setHeader: (k, v) => received.set(k.toLowerCase(), v), end(content) { payload = content; } };
    await gateway({ method, url, body, headers: { host: 'demo.example.test', origin, ...headers } }, response);
    return { status: response.statusCode, received, payload };
  }
  async function admit() {
    const res = await request('/api/gateway', { method: 'POST', body: credentials, headers: contentType });
    assert.equal(res.status, 303);
    return res.received.get('set-cookie');
  }
  return { calls, permits, request, admit };
}

test('unauthenticated deep links and API calls never receive the application or upstream data', async () => {
  const { request, calls } = tester();
  const page = await request('/resultados');
  assert.equal(page.status, 401);
  assert.match(page.payload, /Demostración privada/);
  assert.equal((await request('/api/gateway?route=resultados')).status, 401);
  assert.equal(calls.length, 0);
});

test('admission protects the shell and issues a host-only cookie', async () => {
  const { request, admit } = tester();
  const session = await admit();
  assert.match(session, /; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600$/);
  const admitted = await request('/test/2', { headers: { cookie: session.split(';')[0] } });
  assert.equal(admitted.status, 200);
  assert.match(admitted.payload, /id="root"/);
  assert.equal(admitted.received.get('cache-control'), 'private, no-store');
  const logout = await request('/api/gateway?exit=1', { method: 'POST' });
  assert.equal(logout.status, 303);
  assert.match(logout.received.get('set-cookie'), /Max-Age=0$/);
});

test('rejects bad invitation, other origin, secondary host, altered or expired cookie', async () => {
  const { request, admit } = tester();
  const session = (await admit()).split(';')[0];
  assert.equal((await request('/', { headers: { host: 'preview.example.test' } })).status, 403);
  assert.equal((await request('/api/gateway', { method: 'POST', body: credentials, headers: { ...contentType, origin: 'https://foreign.example.test' } })).status, 403);
  assert.equal((await request('/api/gateway', { method: 'POST', body: { ...credentials, code: randomBytes(32).toString('hex') }, headers: contentType })).status, 401);
  const tampered = session.slice(0, -1) + (session.endsWith('a') ? 'b' : 'a');
  assert.equal((await request('/', { headers: { cookie: tampered } })).status, 401);
  assert.equal((await tester({ now: () => 4601 }).request('/', { headers: { cookie: session } })).status, 401);
  const rotated = { ...env, DEMO_VIEWERS_JSON: JSON.stringify({ tribunal: { ...invitation, sha256: randomBytes(32).toString('hex') } }) };
  assert.equal((await tester({ env: rotated }).request('/', { headers: { cookie: session } })).status, 401);
});

test('admission and logout reject null, missing and foreign origins even with same-origin fetch metadata', async () => {
  const { request, permits } = tester();
  for (const origin of ['null', undefined, 'https://foreign.example.test']) {
    for (const path of ['/api/gateway', '/api/gateway?exit=1']) {
      const denied = await request(path, {
        method: 'POST',
        body: credentials,
        headers: { ...contentType, origin, 'sec-fetch-site': 'same-origin' },
      });
      assert.equal(denied.status, 403);
      assert.equal(denied.received.has('set-cookie'), false);
    }
  }
  assert.equal(permits.length, 0);
});

test('only sends the origin, route, JSON and allowed headers upstream', async () => {
  const { request, admit, calls } = tester();
  const cookie = (await admit()).split(';')[0];
  const res = await request('/api/gateway?route=resultados%2Fintentos&page=2', {
    method: 'POST', body: { testId: 1 },
    headers: { cookie, authorization: 'Bearer synthetic.jwt.token', 'content-type': 'application/json', 'x-demo-gateway-key': 'untrusted' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.received.get('x-catalog-version'), 'v1');
  assert.equal(res.received.has('set-cookie'), false);
  assert.equal(calls[0][0].href, 'https://backend.example.test/api/resultados/intentos?page=2');
  const { headers, body, redirect } = calls[0][1];
  assert.equal(headers.Authorization, 'Bearer synthetic.jwt.token');
  assert.equal(headers.Origin, origin);
  assert.equal(headers['X-Demo-Gateway-Key'], env.DEMO_GATEWAY_KEY);
  assert.equal(headers['X-Demo-Viewer'], 'tribunal');
  assert.equal(headers.cookie, undefined);
  assert.equal(body, '{"testId":1}');
  assert.equal(redirect, 'error');
});

test('rejects unknown paths and fails closed when configuration or upstream is missing', async () => {
  const { request, admit, calls } = tester();
  const cookie = (await admit()).split(';')[0];
  assert.equal((await request('/api/gateway?route=..%2Fadmin', { headers: { cookie } })).status, 404);
  assert.equal((await request('/api/gateway?route=tests&route=resultados', { headers: { cookie } })).status, 400);
  assert.equal((await request('/api/gateway?route=demo-admission-check', { headers: { cookie } })).status, 404);
  assert.equal((await request('/api/gateway?route=auth%2Flogin', {
    method: 'POST', headers: { cookie, 'content-encoding': 'gzip' },
  })).status, 415);
  assert.equal(calls.length, 0);
  assert.equal((await tester({ env: {} }).request('/')).status, 503);
  const noUpstream = tester({ fetchUpstream: () => { throw new Error('offline'); } });
  assert.equal((await noUpstream.request('/api/gateway?route=tests', { headers: { cookie } })).status, 503);
});

test('production alias is enforced and invitation expiry limits cookie validity', async () => {
  assert.equal((await tester({ env: { ...env, VERCEL_ENV: 'preview' } }).request('/')).status, 503);
  assert.equal((await tester({ env: { ...env, VERCEL_ENV: undefined } }).request('/')).status, 503);
  const shortInvite = { ...env, DEMO_VIEWERS_JSON: JSON.stringify({
    tribunal: { ...invitation, expiresAt: '1970-01-01T00:17:00Z' },
  }) };
  const { admit } = tester({ env: shortInvite });
  const session = await admit();
  assert.match(session, /Max-Age=20$/);
  assert.equal((await tester({ env: shortInvite, now: () => 1020 }).request('/', {
    headers: { cookie: session.split(';')[0] },
  })).status, 401);
  assert.equal((await tester({ env: shortInvite, now: () => 1020 }).request('/api/gateway', {
    method: 'POST', body: credentials, headers: contentType,
  })).status, 401);
});

test('admission forwards only an alias and fails closed under a limit or a cold backend', async () => {
  const { permits, admit } = tester();
  await admit();
  const [[url, options]] = permits;
  assert.equal(url.href, 'https://backend.example.test/api/demo-admission-check');
  assert.equal(options.headers['X-Demo-Viewer'], 'tribunal');
  assert.equal(options.headers.authorization, undefined);
  assert.equal(options.body, undefined);
  const input = { method: 'POST', body: credentials, headers: contentType };
  for (const [status, retry] of [[429, '30'], [503, '15']]) {
    const { request } = tester({ fetchUpstream: async () => new Response(null, { status, headers: { 'Retry-After': '30' } }) });
    const response = await request('/api/gateway', input);
    assert.equal(response.status, status);
    assert.equal(response.received.get('retry-after'), retry);
    assert.equal(response.received.has('set-cookie'), false);
    assert.equal(response.received.get('cache-control'), 'private, no-store');
  }
});

test('a timed-out write is not replayed and the retry carries the identical attempt', async () => {
  const cookie = (await tester().admit()).split(';')[0];
  const writes = [];
  const { request } = tester({ fetchUpstream: async (_url, init) => {
    writes.push(init.body);
    if (writes.length === 1) throw new DOMException('deadline', 'TimeoutError');
    return Response.json({ id: 'recibo-sintetico' });
  } });
  const input = { method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: { attemptId: 'intento-sintetico', respuestas: { 1: 'No' } } };
  const failed = await request('/api/gateway?route=resultados', input);
  assert.equal(failed.status, 503);
  assert.equal(writes.length, 1);
  assert.equal((await request('/api/gateway?route=resultados', input)).status, 200);
  assert.equal(writes.length, 2);
  assert.equal(writes[0], writes[1]);
});
