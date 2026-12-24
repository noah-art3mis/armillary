import { capture } from "./observation.js";
import test from "node:test";
import assert from "node:assert/strict";
import { append, register, revise } from "./investigation.js";
import { canSpend, totalCost } from "./spending.js";

test("a correction invalidates dependent evidence and keeps incurred costs", () => {
  const at = "2026-01-01T00:00:00.000Z";
  const state = { events: [], documents: {}, modelCost: 0.25, budget: 1 };
  append(state, { id: "claim", type: "claim" }, at);
  const source = register(
    state,
    "claim",
    { title: "North Bay log", key: "log", cost: 0.25 },
    "source",
    at,
  );
  append(state, { type: "passage", parent: source.id, id: "quote" }, at);
  append(
    state,
    {
      type: "finding",
      id: "finding",
      parent: "claim",
      links: ["quote"],
    },
    at,
  );
  append(
    state,
    {
      type: "report",
      id: "report",
      parent: "claim",
      links: ["finding"],
    },
    at,
  );
  revise(state, source.id, "outdated");
  assert.deepEqual(
    state.events.map((e) => e.status),
    [undefined, undefined, undefined, "outdated", "outdated"],
  );
  assert.equal(source.original, undefined);
  state.cost = 0;
  assert.equal(canSpend(state, 0.51), false);
  state.cost = totalCost(state);
  assert.equal(state.cost, 0.5);
  assert.ok(canSpend(state, 0.5));
  assert.ok(!canSpend(state, 0.51));
});

test("an observation and its assertions use the supplied capture time", () => {
  const source = { id: "source", type: "source" };
  const state = {
    events: [source],
    documents: { source: { origin: "upload", text: "Traffic rose 60%." } },
  };
  const at = "2026-01-01T00:00:00.000Z";
  const result = capture(
    state,
    source,
    {
      title: "Traffic",
      quote: "Traffic rose 60%.",
      assertions: [
        {
          title: "Traffic rose 60%.",
          frame: "comparison",
          roles: { change: "60%", measure: "Traffic" },
        },
      ],
    },
    at,
  );
  assert.equal(result.at, at);
  assert.equal(result.assertions[0].at, at);
  assert.equal(state.updatedAt, at);
});
