import type { Submission } from "../application/session.ts";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";
import assert from "node:assert/strict";
import { investigateHistorical } from "./averitec.ts";

test("the historical runner submits both the original claim date and the exclusive next UTC midnight, without answers", async () => {
  const app = { create: async (input: Submission) => input };
  const row = {
    claim: "Airport closed",
    claim_date: "31-12-2024",
    label: "Refuted",
    questions: ["secret"],
  };
  assert.deepEqual(
    await investigateHistorical(app, row, { provider: "example" }),
    {
      provider: "example",
      text: row.claim,
      time: "2024-12-31",
      endPublishedDate: "2025-01-01T00:00:00.000Z",
    },
  );
  await assert.rejects(
    investigateHistorical(app, { claim: row.claim }, { provider: "example" }),
  );
});
test("runner waits for the submitted case and returns the saved investigation", async () => {
  const { runHistorical } = await import("./historical.ts");
  const row = {
    claim: "Terminal closed",
    claim_date: "29-2-2024",
    label: "Refuted",
  };
  const app = {
    async create(input: Submission) {
      assert.equal(input.time, "2024-02-29");
      assert.equal(input.endPublishedDate, "2024-03-01T00:00:00.000Z");
      return { id: "terminal" };
    },
    async idle(id: string) {
      return { id, status: "done" };
    },
  };
  assert.deepEqual(
    await runHistorical(app, [row], 0, { provider: "openrouter", budget: 1 }),
    { id: "terminal", status: "done", benchmarkId: "averitec-0" },
  );
});

test("the historical CLI requires dedicated Armillary credentials before opening data", (t) => {
  const home = mkdtempSync(join(tmpdir(), "historical-cli-"));
  t.onTestFinished(() => rmdirSync(home));
  const run = (env: NodeJS.ProcessEnv) =>
    spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./historical.ts", import.meta.url)),
        join(home, "missing.json"),
        "0",
        join(home, "output"),
        "fixture",
        "1",
      ],
      { encoding: "utf8", env: { HOME: home, ...env } },
    ).stderr;
  assert.match(
    run({ OPENROUTER_API_KEY: "other", EXA_API_KEY: "other" }),
    /Missing provider configuration/,
  );
  assert.match(
    run({
      ARMILLARY_OPENROUTER_API_KEY: "fixture",
      ARMILLARY_EXA_API_KEY: "fixture",
    }),
    /ENOENT.*missing.json/,
  );
});
