#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077

backend=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
node_bin=$(readlink -f "$(command -v node)")
docker_local=(env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY
  -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock)
container="tesis-host-test-$(openssl rand -hex 8)"
image=postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
cleanup() { "${docker_local[@]}" rm -f "$container" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
"${docker_local[@]}" run --rm -d --name "$container" --network none --tmpfs /var/lib/postgresql/data \
  --mount "type=bind,src=$backend,dst=/app,readonly" \
  --mount "type=bind,src=$node_bin,dst=/usr/local/bin/test-node,readonly" \
  -e POSTGRES_PASSWORD -e POSTGRES_USER=tesis_host -e POSTGRES_DB=tesis_host "$image" >/dev/null
[[ "$("${docker_local[@]}" inspect -f '{{.HostConfig.NetworkMode}}' "$container")" == none ]]
[[ -z "$("${docker_local[@]}" port "$container")" ]]
for ((attempt=1; attempt<=45; attempt++)); do
  if "${docker_local[@]}" exec "$container" pg_isready -q -h 127.0.0.1; then break; fi
  ((attempt<45)); sleep .5
done

export DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=tesis_host DB_NAME=tesis_host
export DB_PASSWORD="$POSTGRES_PASSWORD" JWT_SECRET="$(openssl rand -hex 32)"
export INITIAL_ADMIN_EMAIL= INITIAL_ADMIN_PASSWORD=
run=("${docker_local[@]}" exec -e DB_HOST -e DB_PORT -e DB_USER -e DB_NAME -e DB_PASSWORD
  -e JWT_SECRET -e INITIAL_ADMIN_EMAIL -e INITIAL_ADMIN_PASSWORD)
"${run[@]}" "$container" test-node --version
"${run[@]}" -w /app "$container" test-node dist/database/migrate.js
"${docker_local[@]}" exec "$container" createdb -U tesis_host tesis_pending
"${docker_local[@]}" exec "$container" createdb -U tesis_host tesis_incompatible
"${docker_local[@]}" exec "$container" psql -Xq -v ON_ERROR_STOP=1 -U tesis_host -d tesis_incompatible \
  -c 'CREATE TABLE public.users (id text)'
"${run[@]}" "$container" test-node --test /app/test/host/listen.test.cjs
