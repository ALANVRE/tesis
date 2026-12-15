import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { createGateway } from '../api/gateway.js';

const origin = 'https://demo.example.test';
const env = {
  VERCEL_ENV: 'production',
  DEMO_VERCEL_ORIGIN: origin,
  DEMO_RENDER_ORIGIN: 'https://backend.example.test',
  DEMO_GATEWAY_KEY: randomBytes(32).toString('hex'),
};

function tester(settings = {}) {
  const calls = [];
  const gateway = createGateway({
    env,
    loadShell: async () => '<div id="root"></div>',
    fetchUpstream: async (url, options) => {
      calls.push({ url, options });
      return Response.json({ message: 'Unauthorized' }, { status: 401 });
    },
    ...settings,
  });

  async function request(url, { method = 'GET', body, headers = {} } = {}) {
    const received = new Map();
    let payload;
    const response = {
      statusCode: 200,
      setHeader: (name, value) => received.set(name.toLowerCase(), value),
      end(content) {
        payload = content;
      },
    };
    await gateway(
      {
        method,
        url,
        body,
        headers: {
          host: 'demo.example.test',
          origin,
          'x-vercel-forwarded-for': '192.0.2.1',
          ...headers,
        },
      },
      response,
    );
    return { status: response.statusCode, received, payload };
  }
  return { request, calls };
}

test('los documentos están disponibles sin cookies y no se almacenan en caché', async () => {
  const { request } = tester();
  for (const url of ['/', '/resultados', '/salir-demo']) {
    const response = await request(url);
    assert.equal(response.status, 200);
    assert.match(response.payload, /id="root"/);
    assert.equal(response.received.get('cache-control'), 'private, no-store');
    assert.equal(response.received.has('set-cookie'), false);
  }
  assert.equal((await request('/', { method: 'HEAD' })).payload, undefined);
  assert.equal((await request('/api/gateway?exit=1', { method: 'POST' })).status, 405);
});

test('la API conserva el rechazo de solicitudes sin JWT del backend', async () => {
  const { request } = tester();
  assert.equal((await request('/api/gateway?route=resultados')).status, 401);
});

test('un Host ajeno y entornos Preview quedan bloqueados', async () => {
  assert.equal((await tester().request('/', { headers: { host: 'foreign.test' } })).status, 403);
  assert.equal((await tester({ env: { ...env, VERCEL_ENV: 'preview' } }).request('/')).status, 503);
});

test('las escrituras exigen el Origin exacto', async () => {
  const { request, calls } = tester();
  for (const caller of [undefined, 'null', 'https://foreign.test']) {
    assert.equal(
      (
        await request('/api/gateway?route=auth/login', {
          method: 'POST',
          headers: { origin: caller },
        })
      ).status,
      403,
    );
  }
  assert.equal(calls.length, 0);
});

test('solo envía la IP de Vercel, la clave privada, JWT y cabeceras previstas', async () => {
  const { request, calls } = tester();
  await request('/api/gateway?route=resultados%2Fintentos&page=2', {
    method: 'POST',
    body: {},
    headers: {
      cookie: 'ignored=fixture',
      authorization: 'Bearer synthetic.jwt.token',
      'content-type': 'application/json',
      'x-demo-gateway-key': 'ignored',
      'x-demo-client-ip': '203.0.113.9',
      'x-forwarded-for': '203.0.113.8',
    },
  });
  assert.equal(calls[0].url.href, 'https://backend.example.test/api/resultados/intentos?page=2');
  assert.deepEqual(calls[0].options.headers, {
    'X-Demo-Gateway-Key': env.DEMO_GATEWAY_KEY,
    'X-Demo-Client-Ip': '192.0.2.1',
    Origin: origin,
    Accept: 'application/json',
    Authorization: 'Bearer synthetic.jwt.token',
    'Content-Type': 'application/json',
  });
  assert.equal(
    (
      await request('/api/gateway?route=tests', {
        headers: { 'x-vercel-forwarded-for': undefined, 'x-forwarded-for': '203.0.113.8' },
      })
    ).status,
    403,
  );
});

test('rechaza rutas no válidas, compresión y cuerpos mayores de 100 KiB', async () => {
  const { request, calls } = tester();
  assert.equal((await request('/api/gateway?route=..%2Fadmin')).status, 404);
  assert.equal((await request('/api/gateway?route=tests&route=resultados')).status, 400);
  assert.equal((await request('/api/gateway?route=demo-admission-check')).status, 404);
  assert.equal(
    (
      await request('/api/gateway?route=auth/login', {
        method: 'POST',
        headers: { 'content-encoding': 'gzip' },
      })
    ).status,
    415,
  );
  assert.equal(
    (
      await request('/api/gateway?route=resultados', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'x'.repeat(102401),
      })
    ).status,
    413,
  );
  assert.equal(calls.length, 0);
});

test('conserva Retry-After y no reintenta una escritura cuyo upstream falla', async () => {
  let calls = 0;
  const { request } = tester({
    fetchUpstream: async () => {
      calls++;
      if (calls === 1) throw new Error('timeout sintético');
      return Response.json({}, { status: 429, headers: { 'Retry-After': '15' } });
    },
  });
  const options = { method: 'POST', headers: { 'content-type': 'application/json' }, body: {} };
  assert.equal((await request('/api/gateway?route=auth/login', options)).status, 503);
  assert.equal(calls, 1);
  assert.equal(
    (await request('/api/gateway?route=auth/login', options)).received.get('retry-after'),
    '15',
  );
});
