#!/usr/bin/env bash
set -euo pipefail
image="armillary-check-$$"
docker build -t "$image" .
container=$(docker run -d -p 127.0.0.1::8080 \
 -e PORT=8080 -e ARMILLARY_SECRET=fictional -e ARMILLARY_ORIGIN=https://example.test \
 -e ARMILLARY_OPENROUTER_API_KEY=fixture -e ARMILLARY_EXA_API_KEY=fixture \
 -e GUEST_ALLOWED_MODELS=deepseek/deepseek-v4.1-flash-1214 \
 -e GUEST_CASE_BUDGET_USD=0.20 -e GUEST_DAILY_CASES=3 -e GLOBAL_DAILY_BUDGET_USD=2 "$image")
trap 'docker rm -f "$container" >/dev/null; docker image rm "$image" >/dev/null' EXIT
address=$(docker port "$container" 8080/tcp)
while ! docker logs "$container" 2>&1 | grep -q 'Armillary listening'; do
  if [[ $(docker inspect --format "{{.State.Running}}" "$container") != true ]]; then
    docker logs "$container" >&2
    exit 1
  fi
  sleep 1
done
curl -fsS "http://$address/healthz" | grep '"ok":true' | grep '"publishedChecks":1300'
docker exec --user node "$container" node --input-type=module -e '
  import {findChecks} from "./adapters/sqlite/claim-checks.ts";
  import assert from "node:assert/strict";
  const results = findChecks(process.env.ARMILLARY_CLAIM_INDEX, "eleições");
  assert.equal(new Set(results.map(r => r.publisher)).size, 3);
'
curl -fsS -H 'Host: example.test' "http://$address/" -o /dev/null
