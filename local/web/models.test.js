import test from "node:test";
import assert from "node:assert/strict";
import { modelRows } from "./models.js";
test("one choice per model with base-cost examples and separate ChatGPT access", () => {
  const choices = modelRows([
    { id: "openrouter", available: true },
    { id: "chatgpt", label: "ChatGPT", available: false },
  ]);
  assert.deepEqual(
    choices.map((c) => c.example),
    ["$0.021", "$0.015", "$0.010", "$0.600", undefined],
  );
  assert.deepEqual(
    choices.map((c) => c.intelligence),
    [38, 24, 37, 55, undefined],
  );
  assert.equal(choices[0].modelId, "deepseek/deepseek-v4.1-flash-1214");
  assert.equal(choices[4].provider.id, "chatgpt");
  assert.equal(choices[4].modelId, undefined);
});
