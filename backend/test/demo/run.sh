#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.."
work=$(mktemp -d)
name="tesis91-tls-$(openssl rand -hex 6)"
docker_local=(env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock)
app=
cleanup() {
  if [[ -n "$app" ]]; then kill "$app" 2>/dev/null || true; wait "$app" 2>/dev/null || true; fi
  "${docker_local[@]}" rm -f "$name" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=prueba-tls-postgresql \
  -addext 'subjectAltName=IP:127.0.0.1' -keyout "$work/server.key" -out "$work/server.crt" 2>/dev/null
export DB_HOST=127.0.0.1 DB_USER=tesis_demo_test DB_NAME=tesis_demo_test
export DB_PASSWORD="$(openssl rand -hex 32)" JWT_SECRET="$(openssl rand -hex 32)"
export INITIAL_ADMIN_EMAIL= INITIAL_ADMIN_PASSWORD=
POSTGRES_PASSWORD="$DB_PASSWORD" "${docker_local[@]}" run -d --rm --name "$name" \
  -p 127.0.0.1::5432 --tmpfs /var/lib/postgresql/data \
  --mount "type=bind,src=$work,dst=/cert,readonly" \
  -e POSTGRES_PASSWORD -e POSTGRES_USER="$DB_USER" -e POSTGRES_DB="$DB_NAME" \
  postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7 \
  bash -c 'install -m 600 -o postgres /cert/server.key /tmp/tesis-server.key
    install -m 644 -o postgres /cert/server.crt /tmp/tesis-server.crt
    exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/tesis-server.crt -c ssl_key_file=/tmp/tesis-server.key' >/dev/null
binding=$("${docker_local[@]}" port "$name" 5432/tcp)
[[ "$binding" =~ ^127\.0\.0\.1:[0-9]+$ && "$binding" != 127.0.0.1:55432 ]]
export DB_PORT="${binding##*:}"
for n in {1..45}; do
  "${docker_local[@]}" exec "$name" pg_isready -q -h 127.0.0.1 -U "$DB_USER" && break
  ((n<45)); sleep .5
done
export DB_SSL_MODE=verify-full DB_SSL_CA="$(cat "$work/server.crt")"
node dist/database/migrate.js --check | grep -F 'Base vacía compatible.'
node dist/database/migrate.js
node dist/database/migrate.js --check | grep -Fx 'Esquema compatible. Sin migraciones pendientes.'
node dist/database/migrate.js | grep -Fx 'Sin migraciones pendientes'
node <<'NODE'
const assert = require('node:assert/strict');
const { DataSource } = require('typeorm');
const { databaseOptions } = require('./dist/database/database-options');
(async () => {
  const source = new DataSource(databaseOptions());
  try {
    await source.initialize();
    const [{ ssl }] = await source.query('SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()');
    assert.equal(ssl, true);
  } finally {
    if (source.isInitialized) await source.destroy();
  }
  const ca = process.env.DB_SSL_CA;
  delete process.env.DB_SSL_CA;
  const untrusted = new DataSource(databaseOptions());
  await assert.rejects(untrusted.initialize(), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
  process.env.DB_SSL_CA = ca;
  process.env.DB_HOST = 'localhost';
  const wrongHost = new DataSource(databaseOptions());
  await assert.rejects(wrongHost.initialize(), { code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
  console.log('TLS: sesión cifrada y verificada; CA no confiable y nombre incorrecto rechazados.');
})().catch(() => { console.error('Falló la comprobación de TLS en la base sintética.'); process.exitCode = 1; });
NODE
export INITIAL_ADMIN_EMAIL=propietario-sintetico@example.test DEMO_STUDENT_EMAIL=estudiante-sintetico@example.test
export INITIAL_ADMIN_PASSWORD="$(openssl rand -hex 24)" DEMO_STUDENT_PASSWORD="$(openssl rand -hex 24)"
if CONFIRM_SYNTHETIC_DB=tesis_demo node scripts/provision-demo.cjs >"$work/guard.log" 2>&1; then
  echo 'El aprovisionador de Neon aceptó el destino de ensayo local.' >&2
  exit 1
fi
grep -Fq 'Preparación detenida' "$work/guard.log"
node <<'NODE'
const assert = require('node:assert/strict');
const { compare } = require('bcrypt');
const { DataSource } = require('typeorm');
const { databaseOptions } = require('./dist/database/database-options');
const { provisionSyntheticFixture } = require('./scripts/provision-demo.cjs');
(async () => {
  const attempts = await Promise.allSettled([provisionSyntheticFixture(), provisionSyntheticFixture()]);
  assert.equal(attempts.filter((attempt) => attempt.status === 'fulfilled').length, 1);
  const source = new DataSource(databaseOptions());
  await source.initialize();
  try {
    const accounts = await source.query('SELECT email, rol, password FROM users ORDER BY rol');
    assert.equal(accounts.length, 2);
    assert.deepEqual(accounts.map(({ rol }) => rol), ['admin', 'student']);
    for (const [index, key] of ['INITIAL_ADMIN_PASSWORD', 'DEMO_STUDENT_PASSWORD'].entries()) {
      assert.notEqual(accounts[index].password, process.env[key]);
      assert.ok(await compare(process.env[key], accounts[index].password));
    }
    const assignments = await source.query('SELECT "grupoId", "estudianteId" FROM test_assignments');
    assert.equal(assignments.filter((row) => row.grupoId !== null).length, 1);
    assert.equal(assignments.filter((row) => row.estudianteId !== null).length, 1);
    const [{ total }] = await source.query('SELECT count(*)::int AS total FROM resultados');
    assert.equal(total, 0);
    console.log('Aprovisionamiento: concurrencia serializada, dos roles, bcrypt, dos asignaciones y cero resultados.');
  } finally {
    await source.destroy();
  }
})().catch(() => { console.error('Falló la comprobación de cuentas sintéticas.'); process.exitCode = 1; });
NODE
export TEST_ADMIN_EMAIL="$INITIAL_ADMIN_EMAIL" TEST_ADMIN_PASSWORD="$INITIAL_ADMIN_PASSWORD"
export INITIAL_ADMIN_EMAIL= INITIAL_ADMIN_PASSWORD=
export HOST=127.0.0.1 DEMO_MODE=1 CORS_ORIGIN=https://demo.example.test
export DEMO_GATEWAY_KEY="$(openssl rand -hex 32)"
export PORT="$(node -e 'const s=require("node:net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
[[ "$PORT" != 3000 && "$PORT" != 5173 && "$PORT" != 55432 ]]
node dist/main.js >"$work/api.log" 2>&1 &
app=$!
url="http://127.0.0.1:$PORT/api"
for n in {1..60}; do
  status=$(curl --noproxy '*' -s -o /dev/null -w '%{http_code}' "$url/tests") || true
  [[ "$status" == 403 ]] && break
  kill -0 "$app" || exit 1
  ((n<60)); sleep .25
done
[[ "$(ss -H -ltn "sport = :$PORT" | awk '{print $4}')" == "127.0.0.1:$PORT" ]]
status() { curl --noproxy '*' -sS -o /dev/null -w '%{http_code}' "$@"; }
[[ "$(status -X POST -H 'Content-Type: application/json' -d '{}' "$url/auth/login")" == 403 ]]
[[ "$(status -H "X-Demo-Gateway-Key: $DEMO_GATEWAY_KEY" -H "Origin: $CORS_ORIGIN" -H "X-Demo-Client-Ip: 192.0.2.1" "$url/tests")" == 401 ]]
[[ "$(status -H "X-Demo-Gateway-Key: $DEMO_GATEWAY_KEY" -H 'Origin: https://ajeno.example.test' "$url/tests")" == 403 ]]
[[ "$(status -X POST -H "X-Demo-Gateway-Key: $DEMO_GATEWAY_KEY" -H 'Content-Type: application/json' -d '{}' "$url/auth/login")" == 403 ]]
[[ "$(status -X POST -H "X-Demo-Gateway-Key: $DEMO_GATEWAY_KEY" -H 'Content-Encoding: gzip' -H 'X-Demo-Client-Ip: 192.0.2.1' -d '{}' "$url/auth/login")" == 415 ]]
export TEST_DEMO_API="$url" TEST_DEMO_LOG="$work/api.log"
node <<'NODE'
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const endpoint = process.env.TEST_DEMO_API;
async function post(route, ip, body, token) {
  return fetch(endpoint + route, {
    method: 'POST',
    headers: { 'X-Demo-Gateway-Key': process.env.DEMO_GATEWAY_KEY, 'X-Demo-Client-Ip': ip, Origin: process.env.CORS_ORIGIN,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}
(async () => {
  const owner = await post('/auth/login', '192.0.2.1', { email: process.env.TEST_ADMIN_EMAIL, password: process.env.TEST_ADMIN_PASSWORD });
  assert.equal(owner.status, 201);
  assert.equal((await owner.json()).usuario.rol, 'admin');
  const student = await post('/auth/login', '192.0.2.2', { email: process.env.DEMO_STUDENT_EMAIL, password: process.env.DEMO_STUDENT_PASSWORD });
  assert.equal(student.status, 201);
  const session = await student.json();
  assert.equal(session.usuario.rol, 'student');
  const marker = randomBytes(24).toString('hex');
  const invalid = await post('/resultados', '192.0.2.2', {
    attemptId: 'intento-invalido', respuestas: { 1: marker },
  }, session.token);
  assert.equal(invalid.status, 400);
  const output = readFileSync(process.env.TEST_DEMO_LOG, 'utf8');
  assert.ok(!output.includes(marker) && !output.includes(session.token));
  for (let i = 0; i < 10; i++) assert.equal((await post('/AUTH/Login/', '192.0.2.3', {})).status, 400);
  assert.equal((await post('/auth/login', '192.0.2.3', {})).status, 429);
  assert.equal((await post('/auth/login', '192.0.2.4', {})).status, 400);
  const bad = await post('/auth/login', '192.0.2.4', { email: process.env.TEST_ADMIN_EMAIL, password: randomBytes(20).toString('hex') });
  assert.equal(bad.status, 401);
  for (let i = 0; i < 46; i++) assert.equal((await post('/auth/login', '198.51.100.' + (i + 1), {})).status, 400);
  const blocked = await post('/auth/login', '203.0.113.1', {});
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  const readHeaders = {
    'X-Demo-Gateway-Key': process.env.DEMO_GATEWAY_KEY,
    'X-Demo-Client-Ip': '203.0.113.2',
    Origin: process.env.CORS_ORIGIN,
  };
  for (let i = 0; i < 240; i++) {
    const response = await fetch(endpoint + '/tests', { headers: readHeaders });
    assert.equal(response.status, 401);
    await response.body.cancel();
  }
  assert.equal((await fetch(endpoint + '/tests', { headers: readHeaders })).status, 429);
  console.log('Login por IP y global, y límite API por IP comprobados.');
})().catch(() => { console.error('Falló la comprobación de acceso y límites.'); process.exitCode = 1; });
NODE
for sensitive in "$DB_PASSWORD" "$JWT_SECRET" "$DEMO_GATEWAY_KEY" "$TEST_ADMIN_PASSWORD" "$DEMO_STUDENT_PASSWORD"; do
  if grep -Fq -- "$sensitive" "$work/api.log"; then
    echo 'Un log sintético contiene un valor sensible.' >&2
    exit 1
  fi
done
allowed=$(curl --noproxy '*' -sS -o /dev/null -w '%header{access-control-allow-origin}' \
  -H "X-Demo-Gateway-Key: $DEMO_GATEWAY_KEY" -H "Origin: $CORS_ORIGIN" -H "X-Demo-Client-Ip: 192.0.2.1" "$url/tests")
[[ "$allowed" == "$CORS_ORIGIN" ]]
if env -u DEMO_GATEWAY_KEY node dist/main.js >"$work/missing.log" 2>&1; then
  echo 'El perfil sin llave no fue rechazado.' >&2
  exit 1
fi
grep -q 'Perfil de demostración incompleto o inseguro' "$work/missing.log"
echo 'Puerta API: 403 directo; 401 con acceso de pasarela sin JWT; origen ajeno rechazado; CORS exacto y perfil incompleto rechazado.'
