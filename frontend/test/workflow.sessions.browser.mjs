import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:https';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createGateway } from '../api/gateway.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const origin = new URL(process.env.WORKFLOW_TEST_ORIGIN);
const backend = new URL(process.env.WORKFLOW_TEST_BACKEND);
const artifact = process.env.WORKFLOW_PRIVATE_BUILD;
for (const endpoint of [origin, backend]) assert.equal(endpoint.hostname, '127.0.0.1');
assert.ok(artifact && process.env.WORKFLOW_TEST_STUDENT);
const testAccount = 'estudiante-fase10@example.test';
const choice = (page) => page.getByRole('radio');
const next = (page) => page.getByRole('button', { name: 'Siguiente', exact: true });

async function browserFor(t, flags = []) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN || undefined,
    args: flags,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  page.on('dialog', (dialog) => dialog.accept());
  return page;
}

async function login(page) {
  await page.getByLabel('Correo electrónico').fill(testAccount);
  await page.getByLabel('Contraseña', { exact: true }).fill(process.env.WORKFLOW_TEST_STUDENT);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/test');
}

function instrument(page, name) {
  return page.getByRole('article').filter({ has: page.getByRole('heading', { name }) });
}

async function startAndSave(page, name) {
  await instrument(page, name).getByRole('button', { name: 'Iniciar cuestionario' }).click();
  await choice(page).first().check();
  await next(page).click();
  await choice(page).nth(1).check();
  await page.getByRole('status').getByText('Guardado correctamente', { exact: false }).waitFor();
  return new URL(page.url()).pathname;
}

async function resume(page, name, attempt) {
  await instrument(page, name).getByRole('link', { name: 'Continuar cuestionario' }).click();
  assert.equal(new URL(page.url()).pathname, attempt);
  await choice(page).nth(1).waitFor();
  assert.equal(await choice(page).nth(1).isChecked(), true);
  await page.getByRole('button', { name: 'Anterior', exact: true }).click();
  assert.equal(await choice(page).first().isChecked(), true);
  await next(page).click();
  await next(page).click();
  assert.deepEqual(
    await choice(page).evaluateAll((inputs) => inputs.map((input) => input.checked)),
    Array.from({ length: await choice(page).count() }, () => false),
  );
}

test(
  'el backend rechaza un guardado con JWT realmente expirado y recupera solo lo confirmado',
  { timeout: 105000 },
  async (t) => {
    const page = await browserFor(t);
    // Keep the UI timer behind the real backend clock to exercise its HTTP rejection.
    await page.clock.setFixedTime(new Date(Date.now() - 120000));
    await page.goto(origin.href);
    await login(page);
    const attempt = await startAndSave(page, /Orientación Vocacional/i);
    const expiry = await page.evaluate(
      () =>
        JSON.parse(
          atob(sessionStorage.getItem('token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/')),
        ).exp * 1000,
    );
    assert.ok(expiry > Date.now() && expiry - Date.now() <= 60000);
    await next(page).click();
    await page.getByRole('status').getByText('Guardado correctamente', { exact: false }).waitFor();
    await delay(Math.max(0, expiry - Date.now()) + 300);
    const response = page.waitForResponse(
      (r) =>
        r.request().method() === 'PUT' &&
        r.url().endsWith(attempt.replace('/evaluar/', '/intentos/') + '/progreso'),
    );
    await choice(page).first().check();
    assert.equal((await response).status(), 401);
    await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
    assert.equal(await page.getByText('Guardado correctamente').count(), 0);
    await login(page);
    const continueLink = instrument(page, /Orientación Vocacional/i).getByRole('link', {
      name: 'Continuar cuestionario',
    });
    await continueLink.click();
    assert.equal(new URL(page.url()).pathname, attempt);
    await choice(page).first().waitFor();
    assert.equal(await choice(page).first().isChecked(), false);
    await page.getByRole('button', { name: 'Anterior', exact: true }).click();
    assert.equal(await choice(page).nth(1).isChecked(), true);
    await page.getByRole('button', { name: 'Anterior', exact: true }).click();
    assert.equal(await choice(page).first().isChecked(), true);
  },
);

test(
  'una invitación que vence en la pasarela real bloquea documento y API y permite recuperar el mismo intento',
  { timeout: 85000 },
  async (t) => {
    const temp = await mkdtemp(join(tmpdir(), 'tesis-invitation-'));
    t.after(() => rm(temp, { force: true, recursive: true }));
    const key = join(temp, 'fixture.key');
    const cert = join(temp, 'fixture.crt');
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=127.0.0.1',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
        '-keyout',
        key,
        '-out',
        cert,
      ],
      { stdio: 'ignore' },
    );
    const certificate = await readFile(cert);
    const spki = createHash('sha256')
      .update(
        createPublicKey(certificate).export({
          type: 'spki',
          format: 'der',
        }),
      )
      .digest('base64');
    let gateway;
    const server = createServer(
      { key: await readFile(key), cert: certificate },
      async (req, res) => {
        try {
          const url = new URL(req.url, 'https://127.0.0.1');
          const asset = /^\/assets\/[\w.-]+\.(js|css)$/.exec(url.pathname);
          if (asset || url.pathname === '/favicon.svg') {
            res.setHeader(
              'Content-Type',
              { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' }[
                url.pathname.split('.').at(-1)
              ],
            );
            return res.end(await readFile(join(artifact, url.pathname)));
          }
          if (url.pathname.startsWith('/api/demo/'))
            url.searchParams.set('route', url.pathname.slice(10));
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          await gateway(
            {
              method: req.method,
              headers: req.headers,
              url: url.pathname + url.search,
              body: chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined,
            },
            res,
          );
        } catch {
          res.statusCode = 500;
          res.end();
        }
      },
    );
    t.after(
      () =>
        new Promise((resolve) => {
          server.closeAllConnections();
          server.close(resolve);
        }),
    );
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const canonical = 'https://127.0.0.1:' + server.address().port;
    const expiry = Math.floor(Date.now() / 1000) + 25;
    const invite = (seconds) => ({
      code: randomBytes(32).toString('hex'),
      expiresAt: new Date(seconds * 1000).toISOString().replace('.000Z', 'Z'),
    });
    const first = invite(expiry);
    const second = invite(expiry + 75);
    gateway = createGateway({
      env: {
        VERCEL_ENV: 'production',
        DEMO_VERCEL_ORIGIN: canonical,
        DEMO_RENDER_ORIGIN: 'https://upstream.example.test',
        DEMO_GATEWAY_KEY: randomBytes(32).toString('hex'),
        DEMO_SESSION_SECRET: randomBytes(32).toString('hex'),
        DEMO_VIEWERS_JSON: JSON.stringify(
          Object.fromEntries(
            Object.entries({ primero: first, segundo: second }).map(([alias, invite]) => [
              alias,
              {
                expiresAt: invite.expiresAt,
                sha256: createHash('sha256').update(invite.code).digest('hex'),
              },
            ]),
          ),
        ),
      },
      loadShell: () => readFile(join(artifact, 'index.html')),
      fetchUpstream: (url, init) =>
        url.pathname === '/api/demo-admission-check'
          ? Promise.resolve(new Response(null, { status: 204 }))
          : fetch(new URL(url.pathname + url.search, backend), init),
    });
    const page = await browserFor(t, ['--ignore-certificate-errors-spki-list=' + spki]);
    const admit = async (alias, code) => {
      await page.getByLabel('Alias').fill(alias);
      await page.getByLabel('Código').fill(code);
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
    };
    assert.equal((await page.goto(canonical)).status(), 401);
    await admit('primero', first.code);
    await login(page);
    const attempt = await startAndSave(page, /Salud General/i);
    await page.getByRole('heading', { name: 'Demostración privada' }).waitFor({ timeout: 32000 });
    assert.equal(await choice(page).count(), 0);
    assert.equal((await page.goto(canonical + attempt)).status(), 401);
    const denied = await page.evaluate(async () => {
      const response = await fetch('/api/demo/evaluaciones/disponibles');
      return [response.status, await response.text(), response.headers.get('cache-control')];
    });
    assert.deepEqual(denied, [401, '', 'private, no-store']);
    await admit('segundo', second.code);
    await login(page);
    await resume(page, /Salud General/i, attempt);
  },
);
