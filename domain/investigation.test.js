import test from "node:test";
import assert from "node:assert/strict";
import { append, register, revise } from "./investigation.js";
import { canSpend, totalCost } from "./spending.js";

test("a correction invalidates dependent evidence and keeps incurred costs", () => {
  const state = { events: [], documents: {}, modelCost: 0.25, budget: 1 };
  append(state, { id: "claim", type: "claim" });
  const source = register(
    state,
    "claim",
    { title: "North Bay log", key: "log", cost: 0.25 },
    "source",
  );
  append(state, { type: "passage", parent: source.id, id: "quote" });
  append(state, {
    type: "finding",
    id: "finding",
    parent: "claim",
    links: ["quote"],
  });
  append(state, {
    type: "report",
    id: "report",
    parent: "claim",
    links: ["finding"],
  });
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
