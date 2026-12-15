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
const { createGateway } = await import(
  artifact
    ? pathToFileURL(resolve(artifact, 'functions/api/gateway.func/api/gateway.js')).href
    : new URL('../api/gateway.js', import.meta.url).href
);

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const vercel = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const routes = vercel.routes.filter(({ src, dest }) => src && dest && src !== '/(.*)');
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

test(
  'Chromium accede directamente al shell y la API conserva el 401',
  { timeout: 30_000 },
  async (t) => {
    const work = await mkdtemp(join(tmpdir(), 'tesis-gateway-chromium-'));
    t.after(() => rm(work, { recursive: true, force: true }));
    const keyPath = join(work, 'local.key');
    const certPath = join(work, 'local.crt');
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
        keyPath,
        '-out',
        certPath,
      ],
      { stdio: 'ignore' },
    );
    const cert = await readFile(certPath);
    const tls = { key: await readFile(keyPath), cert };
    const spki = createHash('sha256')
      .update(createPublicKey(cert).export({ type: 'spki', format: 'der' }))
      .digest('base64');

    const upstream = [];
    let gateway;
    const canonical = await listen(
      createServer(tls, async (req, res) => {
        const path = new URL(req.url, canonical).pathname;
        const rule = routes.find(({ src }) => new RegExp('^' + src + '$').test(path));
        const rewritten = rule && path.replace(new RegExp('^' + rule.src + '$'), rule.dest);
        const asset = rewritten || path;
        if (
          artifact &&
          req.method === 'GET' &&
          (asset === '/index.html' ||
            asset === '/favicon.svg' ||
            /^\/assets\/[\w.-]+\.(js|css)$/.test(asset))
        ) {
          const file = await readFile(join(artifact, 'static', asset)).catch((error) => {
            if (error.code !== 'ENOENT') throw error;
          });
          if (file) {
            const types = {
              html: 'text/html',
              js: 'text/javascript',
              css: 'text/css',
              svg: 'image/svg+xml',
            };
            res.setHeader('Content-Type', types[asset.split('.').at(-1)]);
            res.end(file);
            return;
          }
        }
        const url = rewritten || req.url;
        await gateway(
          {
            method: req.method,
            headers: { ...req.headers, 'x-vercel-forwarded-for': '192.0.2.10' },
            url,
          },
          res,
        );
      }),
      t,
    );
    gateway = createGateway({
      env: {
        VERCEL_ENV: 'production',
        DEMO_VERCEL_ORIGIN: canonical,
        DEMO_RENDER_ORIGIN: 'https://backend.example.test',
        DEMO_GATEWAY_KEY: randomBytes(32).toString('hex'),
      },
      ...(artifact ? {} : { loadShell: async () => '<h1>Aplicación sintética</h1>' }),
      fetchUpstream: async (url, init) => {
        upstream.push(url.pathname);
        assert.equal(init.headers.Authorization, undefined);
        return Response.json({ message: 'Unauthorized' }, { status: 401 });
      },
    });
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_BIN || undefined,
      args: ['--ignore-certificate-errors-spki-list=' + spki],
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    assert.equal((await page.goto(canonical)).status(), 200);
    await page
      .getByRole('heading', { name: artifact ? 'Iniciar sesión' : 'Aplicación sintética' })
      .waitFor();
    assert.equal(await page.evaluate(async () => (await fetch('/api/demo/tests')).status), 401);
    assert.deepEqual(upstream, ['/api/tests']);
  },
);
