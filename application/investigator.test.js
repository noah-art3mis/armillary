import { test } from "vitest";
import assert from "node:assert/strict";
import { investigator } from "./investigator.ts";

test("model dispatch checkpoints before a retry and the answer settles against the current question", () => {
  const state = { events: [], tokens: 0, modelCost: 0 };
  const saved = [];
  const port = investigator({
    state,
    metered: true,
    save: () => saved.push(structuredClone(state)),
    canSpend: () => true,
  });
  assert.equal(port.request().allowTools, true);
  assert.equal(saved[0].modelPending, true);
  state.events.push({
    id: "question",
    type: "message",
    actor: "user",
    intent: "question",
  });
  assert.equal(port.request().allowTools, false);
  assert.equal(saved[1].uncertain, true);
  port.received({
    text: "Airport open",
    cost: 0.12,
    tokens: 15,
    complete: true,
    receipted: true,
  });
  assert.equal(saved[2].modelPending, undefined);
  assert.equal(saved[2].events.at(-1).parent, "question");
  assert.equal(saved[2].modelCost, 0.12);
  assert.equal(saved[2].tokens, 15);
});
