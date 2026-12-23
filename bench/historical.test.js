import test from "node:test";
import assert from "node:assert/strict";
import { investigateHistorical } from "./averitec.js";

test("the historical runner submits both the original claim date and the exclusive next UTC midnight, without answers", async () => {
  const app = { create: async (input) => input };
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
  await assert.rejects(investigateHistorical(app, { claim: row.claim }, {}));
});
test("runner waits for the submitted case and returns the saved investigation", async () => {
  const { runHistorical } = await import("./historical.js");
  const row = {
    claim: "Terminal closed",
    claim_date: "29-2-2024",
    label: "Refuted",
  };
  const app = {
    async create(input) {
      assert.equal(input.time, "2024-02-29");
      assert.equal(input.endPublishedDate, "2024-03-01T00:00:00.000Z");
      return { id: "terminal" };
    },
    async idle(id) {
      return { id, status: "done" };
    },
  };
  assert.deepEqual(
    await runHistorical(app, [row], 0, { provider: "openrouter", budget: 1 }),
    { id: "terminal", status: "done", benchmarkId: "averitec-0" },
  );
});
