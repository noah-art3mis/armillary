#!/usr/bin/env bash
set -euo pipefail
export COMPOSE_PROJECT_NAME=armillary-smoke-$$
export ARMILLARY_IMAGE=armillary-smoke:$$
trap 'docker compose down -v ; docker image rm "$ARMILLARY_IMAGE"' EXIT
docker compose up --build --wait
origin=http://127.0.0.1:3000
curl -fsS "$origin/api/config" | grep -q '"localKeys"'
curl -fsS -H "Origin: $origin" -H 'Content-Type: application/json' -d '{"provider":"airport"}' "$origin/api/cases" >/dev/null
docker compose up --force-recreate --wait
curl -fsS "$origin/api/config" | grep -q '"cases":\[{'
