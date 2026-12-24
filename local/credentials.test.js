import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localCredentials } from "./credentials.js";
test("dedicated Armillary credentials cannot mix with older project keys", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "credentials-"));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const env = {
    ARMILLARY_OPENROUTER_API_KEY: "other",
    ARMILLARY_EXA_API_KEY: "other",
    ARMILLARY_PORT: "1234",
  };
  assert.deepEqual(await localCredentials(dir, env), env);
  await writeFile(join(dir, "exa-key"), "new-exa\n");
  const partial = await localCredentials(dir, env);
  assert.equal(partial.ARMILLARY_OPENROUTER_API_KEY, undefined);
  assert.equal(partial.ARMILLARY_EXA_API_KEY, "new-exa");
  await writeFile(join(dir, "openrouter-key"), "new-router");
  assert.deepEqual(await localCredentials(dir, env), {
    ...env,
    ARMILLARY_OPENROUTER_API_KEY: "new-router",
    ARMILLARY_EXA_API_KEY: "new-exa",
  });
});
