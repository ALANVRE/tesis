// Requires Chromium, OpenSSL and Playwright available to the test runner.
// Run: PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_BIN=/usr/bin/chromium node --test test/gateway.browser.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:https';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

// Set VERCEL_ARTIFACT to the directory with functions/ and static/ from the builders.
const artifact = process.env.VERCEL_ARTIFACT;
const { createGateway } = await import(artifact
  ? pathToFileURL(resolve(artifact, 'functions/api/gateway.func/api/gateway.js')).href
  : new URL('../api/gateway.js', import.meta.url).href);

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const vercel = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const routes = vercel.routes.filter(({ src, dest }) => src && dest && src !== '/(.*)');
const code = randomBytes(32).toString('hex');
const alias = 'visitante-sintetico';

async function listen(server, t) {
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return 'https://127.0.0.1:' + server.address().port;
}

test('Chromium envía el Origin exacto en los formularios de acceso y salida', { timeout: 30_000 }, async (t) => {
  const work = await mkdtemp(join(tmpdir(), 'tesis-gateway-chromium-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  const keyPath = join(work, 'local.key');
  const certPath = join(work, 'local.crt');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', keyPath, '-out', certPath], { stdio: 'ignore' });
  const cert = await readFile(certPath);
  const tls = { key: await readFile(keyPath), cert };
  const spki = createHash('sha256').update(createPublicKey(cert).export({ type: 'spki', format: 'der' })).digest('base64');

  const requests = [];
  const upstream = [];
  const resources = [];
  const documents = [];
  let gateway;
  const canonical = await listen(createServer(tls, async (req, res) => {
    const path = new URL(req.url, canonical).pathname;
    const rule = routes.find(({ src }) => new RegExp('^' + src + '$').test(path));
    let body;
    if (req.headers['sec-fetch-dest'] === 'document') {
      res.on('finish', () => documents.push({ path, status: res.statusCode }));
    }
    if (req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = Buffer.concat(chunks).toString('utf8');
      res.on('finish', () => requests.push({
        path: req.url, origin: req.headers.origin, site: req.headers['sec-fetch-site'], status: res.statusCode,
      }));
    }
    const rewritten = rule && path.replace(new RegExp('^' + rule.src + '$'), rule.dest);
    const asset = rewritten || path;
    if (artifact && req.method === 'GET' && (asset === '/index.html' ||
        asset === '/favicon.svg' || /^\/assets\/[\w.-]+\.(js|css)$/.test(asset))) {
      const file = await readFile(join(artifact, 'static', asset)).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (file) {
        const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
        res.setHeader('Content-Type', types[asset.split('.').at(-1)]);
        resources.push({ path: asset, status: 200 });
        res.end(file);
        return;
      }
    }
    const url = rewritten || req.url;
    await gateway({ method: req.method, headers: req.headers, url, body }, res);
  }), t);
  const foreign = await listen(createServer(tls, (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end('<form method="post" action="' + canonical + '/api/gateway">' +
      '<input name="alias" value="' + alias + '"><input name="code" value="' + code + '"><button>Enviar</button></form>');
  }), t);
  gateway = createGateway({
    env: {
      VERCEL_ENV: 'production',
      DEMO_VERCEL_ORIGIN: canonical,
      DEMO_RENDER_ORIGIN: 'https://backend.example.test',
      DEMO_GATEWAY_KEY: randomBytes(32).toString('hex'),
      DEMO_SESSION_SECRET: randomBytes(32).toString('hex'),
      DEMO_VIEWERS_JSON: JSON.stringify({
        [alias]: { sha256: createHash('sha256').update(code).digest('hex'), expiresAt: '1970-01-01T00:17:00Z' },
      }),
    },
    now: () => 1000,
    ...(artifact ? {} : { loadShell: async () => '<h1>Aplicación sintética</h1>' }),
    fetchUpstream: async (url, init) => {
      upstream.push(url.pathname);
      if (url.pathname === '/api/demo-admission-check') return new Response(null, { status: 204 });
      assert.equal(init.headers.Authorization, undefined);
      return Response.json({ message: 'Unauthorized' }, { status: 401 });
    },
  });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN || undefined,
    args: ['--ignore-certificate-errors-spki-list=' + spki],
  });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const initial = await page.goto(canonical);
  assert.equal(initial.status(), 401);
  const policy = initial.headers()['referrer-policy'];
  if (artifact) {
    for (const path of ['/index.html', '/demo-private/index.html', '/dashboard']) {
      const denied = await page.goto(canonical + path);
      assert.equal(denied.status(), 401);
      assert.match(await denied.text(), /Demostración privada/);
    }
    await page.goto(canonical);
  }
  assert.equal(await page.evaluate(async () => (await fetch('/api/demo/tests')).status), 401);
  assert.deepEqual(upstream, []);

  async function submit(button) {
    const response = page.waitForResponse((res) => res.request().method() === 'POST');
    await page.getByRole('button', { name: button }).click();
    return response;
  }

  await page.getByLabel('Alias').fill(alias);
  await page.getByLabel('Código').fill(randomBytes(32).toString('hex'));
  const invalid = await submit('Entrar');
  await page.goto(canonical);
  await page.getByLabel('Alias').fill(alias);
  await page.getByLabel('Código').fill(code);
  const admission = await submit('Entrar');
  await page.waitForLoadState('domcontentloaded');
  const [cookie] = await context.cookies(canonical);
  if (admission.status() === 303) {
    if (artifact) {
      t.diagnostic(JSON.stringify({ documents, resources }));
      assert.equal(documents.at(-1).status, 200, 'GET / tras aceptar la invitación');
      await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
      assert.ok(resources.some(({ path }) => path.endsWith('.js')));
      assert.ok(resources.some(({ path }) => path.endsWith('.css')));
      const favicon = await page.evaluate(async () => {
        const response = await fetch('/favicon.ico');
        return { status: response.status, type: response.headers.get('content-type') };
      });
      assert.deepEqual(favicon, { status: 200, type: 'image/svg+xml' });
      const deep = await page.goto(canonical + '/dashboard');
      assert.equal(deep.status(), 200);
      await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
    } else {
      assert.equal(await page.getByRole('heading', { name: 'Aplicación sintética' }).count(), 1);
    }
    assert.equal(await page.evaluate(async () => (await fetch('/api/demo/tests')).status), 401);
  }

  assert.equal((await page.goto(canonical + '/salir-demo')).status(), 200);
  const logout = await submit('Cerrar acceso');
  await page.waitForLoadState('domcontentloaded');
  assert.equal(await page.evaluate(async () => (await fetch('/api/demo/tests')).status), 401);
  await page.goto(foreign);
  const crossed = await submit('Enviar');

  // Evidence includes status and origin only. Form data and cookie values stay out of output.
  t.diagnostic(JSON.stringify({ policy, canonical, foreign, requests, documents, resources }));
  assert.equal(policy, 'same-origin');
  assert.equal(invalid.status(), 401);
  assert.equal(admission.status(), 303);
  assert.match(await admission.headerValue('set-cookie'), /; Max-Age=20$/);
  assert.equal(cookie?.name, '__Host-tesis-demo');
  assert.equal(cookie?.secure, true);
  assert.equal(cookie?.httpOnly, true);
  assert.equal(cookie?.sameSite, 'Strict');
  assert.equal(logout.status(), 303);
  assert.match(await logout.headerValue('set-cookie'), /; Max-Age=0$/);
  assert.equal((await context.cookies(canonical)).length, 0);
  assert.equal(crossed.status(), 403);
  assert.deepEqual(requests.map(({ origin }) => origin), [canonical, canonical, canonical, foreign]);
  assert.deepEqual(upstream, ['/api/demo-admission-check', '/api/demo-admission-check', '/api/tests']);
});
