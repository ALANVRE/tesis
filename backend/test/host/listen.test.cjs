const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');

const port = 3677;
const suffix = ':' + port.toString(16).toUpperCase().padStart(4, '0');
const loopbackV4 = '0100007F';
const loopbackV6 = '00000000000000000000000001000000';
const wildcardV4 = '00000000';
const wildcardV6 = '00000000000000000000000000000000';
const origins = ['http://127.0.0.1:3678', 'http://localhost:3678'];
const endpoint = (host = '127.0.0.1') => `http://${host}:${port}/api/tests`;

function listeners() {
  return ['/proc/net/tcp', '/proc/net/tcp6']
    .flatMap((path) => readFileSync(path, 'utf8').trim().split('\n').slice(1))
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields[1].endsWith(suffix) && fields[3] === '0A')
    .map((fields) => fields[1].split(':')[0])
    .sort();
}

async function withBackend({ host, db, cwd = tmpdir() }, verify) {
  const env = {
    ...process.env,
    DB_NAME: db ?? process.env.DB_NAME,
    PORT: String(port),
    CORS_ORIGIN: origins.join(','),
  };
  if (host === undefined) delete env.HOST;
  else env.HOST = host;

  const child = spawn(process.execPath, ['/app/dist/main.js'], {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(child, 'close');
  let logs = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (data) => {
      logs += data;
    });
  }
  try {
    await verify(child, closed, () => logs);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
}

async function waitForApi(child, url) {
  for (let attempt = 0; attempt < 100; attempt++) {
    assert.equal(child.exitCode, null, 'NestJS terminó antes de responder');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(500) });
      if (response.status === 401) return;
    } catch {}
    await delay(60);
  }
  assert.fail('NestJS no respondió HTTP 401');
}

async function expectBinding(options, expected, address) {
  assert.deepEqual(listeners(), []);
  await withBackend(options, async (child) => {
    await waitForApi(child, endpoint(address));
    assert.deepEqual(listeners(), [expected]);
  });
  assert.deepEqual(listeners(), []);
}

async function expectRejection(options, message, expectedSockets = []) {
  await withBackend(options, async (child, closed, logs) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      assert.deepEqual(listeners(), expectedSockets);
      if (child.exitCode !== null) {
        assert.equal((await closed)[0], 1);
        assert.match(logs(), message);
        return;
      }
      await delay(50);
    }
    assert.fail('NestJS no rechazó la configuración');
  });
  assert.deepEqual(listeners(), expectedSockets);
}

test('HOST IPv4 loopback', () =>
  expectBinding({ host: '127.0.0.1' }, loopbackV4));
test('HOST IPv6 loopback', () =>
  expectBinding({ host: '::1' }, loopbackV6, '[::1]'));
test('HOST omitida preserva el comodín original de NestJS', () =>
  expectBinding({}, wildcardV6));
test('HOST 0.0.0.0 escucha en todas las interfaces IPv4', () =>
  expectBinding({ host: '0.0.0.0' }, wildcardV4));
test('HOST :: escucha en todas las interfaces IPv6', () =>
  expectBinding({ host: '::' }, wildcardV6));

test('HOST se carga desde el .env antes de iniciar NestJS', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'tesis-host-'));
  try {
    writeFileSync(join(cwd, '.env'), 'HOST=127.0.0.1\n', { mode: 0o600 });
    await expectBinding({ cwd }, loopbackV4);
  } finally {
    rmSync(cwd, { recursive: true });
  }
});

for (const [name, host] of [
  ['vacía', ''],
  ['nombre DNS', 'localhost'],
  ['IP mal formada', '127.0.0.999'],
]) {
  test(`HOST ${name} se rechaza sin abrir un socket`, () =>
    expectRejection({ host }, /HOST debe ser una dirección IP válida/));
}

test('un puerto ocupado impide iniciar y el propietario original sigue respondiendo', async () => {
  const server = createServer((_, response) =>
    response.end('listener original'),
  );
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  try {
    await expectRejection({ host: '127.0.0.1' }, /EADDRINUSE/, [loopbackV4]);
    assert.equal(await (await fetch(endpoint())).text(), 'listener original');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('CORS autoriza los orígenes del perfil y omite la cabecera para orígenes ajenos', async () => {
  await withBackend({ host: '127.0.0.1' }, async (child) => {
    await waitForApi(child, endpoint());
    for (const origin of origins) {
      const response = await fetch(endpoint(), {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
      });
      assert.equal(response.status, 204);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
    }
    const foreign = await fetch(endpoint(), {
      headers: { Origin: 'https://otro.example.test' },
    });
    assert.equal(foreign.status, 401);
    assert.equal(foreign.headers.get('access-control-allow-origin'), null);
  });
});

test('un esquema pendiente bloquea el arranque sin abrir un socket', () =>
  expectRejection(
    { host: '127.0.0.1', db: 'tesis_pending' },
    /migraciones pendientes/i,
  ));
test('un esquema incompatible bloquea el arranque sin abrir un socket', () =>
  expectRejection(
    { host: '127.0.0.1', db: 'tesis_incompatible' },
    /esquema incompatible/i,
  ));
