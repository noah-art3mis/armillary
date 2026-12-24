import { test } from "vitest";
import assert from "node:assert/strict";
import { modelRows } from "./models.ts";
test("one choice per model with base-cost examples", () => {
  assert.equal(
    modelRows([
      {
        id: "openrouter",
        label: "OpenRouter",
        available: true,
        models: ["deepseek/deepseek-v4.1-flash-1214"],
      },
    ]).length,
    1,
  );
  const choices = modelRows([
    { id: "openrouter", label: "OpenRouter", available: true },
  ]);
  assert.deepEqual(
    choices.map((c) => "example" in c && c.example),
    ["$0.021", "$0.015", "$0.010", "$0.600"],
  );
  assert.deepEqual(
    choices.map((c) => "intelligence" in c && c.intelligence),
    [38, 24, 37, 55],
  );
  assert.equal(choices[0].modelId, "deepseek/deepseek-v4.1-flash-1214");
});
